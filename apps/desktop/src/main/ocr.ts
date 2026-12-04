import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import type { Logger, OcrLine } from '@divbelt/plugin-api';

/** Reads image files with the OCR engine built into Windows; one request per input line, one JSON reply per line. */
export const WORKER_SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType = WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation${'`'}1'
})[0]
function Await($op, [Type]$t) { $task = $asTask.MakeGenericMethod($t).Invoke($null, @($op)); $task.Wait(); $task.Result }
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if ($null -eq $engine) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new('en-US')) }
[Console]::Out.WriteLine((@{ ready = ($null -ne $engine) } | ConvertTo-Json -Compress))
while ($null -ne ($line = [Console]::In.ReadLine())) {
  $id = $null
  try {
    $req = $line | ConvertFrom-Json
    $id = $req.id
    $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($req.path)) ([Windows.Storage.StorageFile])
    $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    try {
      $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
      $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
      $res = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
    } finally { $stream.Dispose() }
    $lines = @(foreach ($l in $res.Lines) {
      @{ text = $l.Text; words = @(foreach ($w in $l.Words) {
        $r = $w.BoundingRect
        @{ text = $w.Text; x = [double]$r.X; y = [double]$r.Y; width = [double]$r.Width; height = [double]$r.Height }
      }) }
    })
    [Console]::Out.WriteLine((@{ id = $id; lines = $lines } | ConvertTo-Json -Depth 6 -Compress))
  } catch {
    [Console]::Out.WriteLine((@{ id = $id; error = $_.Exception.Message } | ConvertTo-Json -Compress))
  }
}
`;

interface Reply {
  id?: number;
  ready?: boolean;
  lines?: Array<{ text: string; words: OcrLine['words'] }>;
  error?: string;
}

type Spawn = () => ChildProcessWithoutNullStreams;

/** A long-lived OCR worker process: started on first use, restarted after it dies, one request at a time. */
export class OcrWorker {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private ready: Promise<void> | null = null;
  private nextId = 1;
  private readonly waiting = new Map<number, { ok: (r: Reply) => void; fail: (e: Error) => void }>();
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly log: Logger,
    private readonly spawnWorker: Spawn,
    private readonly timeoutMs = 15_000,
  ) {}

  /** Lines read from the image file at `path`, top to bottom. */
  read(path: string): Promise<OcrLine[]> {
    const job = this.queue.then(() => this.request(path));
    this.queue = job.catch(() => undefined);
    return job;
  }

  dispose(): void {
    this.proc?.kill();
    this.proc = null;
    this.ready = null;
  }

  private start(): Promise<void> {
    if (this.ready) return this.ready;
    const proc = this.spawnWorker();
    this.proc = proc;
    this.ready = new Promise<void>((ok, fail) => {
      createInterface({ input: proc.stdout }).on('line', (line) => {
        let r: Reply;
        try {
          r = JSON.parse(line) as Reply;
        } catch {
          return;
        }
        if (r.ready !== undefined) return r.ready ? ok() : fail(new Error('Windows OCR is not available.'));
        const w = r.id === undefined ? undefined : this.waiting.get(r.id);
        if (!w) return;
        this.waiting.delete(r.id!);
        w.ok(r);
      });
      proc.stderr.on('data', (d: Buffer) => this.log.warn(`ocr worker: ${d.toString().trim()}`));
      proc.on('error', (err) => fail(err));
      proc.on('exit', (code) => {
        if (this.proc === proc) {
          this.proc = null;
          this.ready = null;
        }
        fail(new Error(`The OCR worker stopped (code ${code}).`));
        for (const w of this.waiting.values()) w.fail(new Error('The OCR worker stopped.'));
        this.waiting.clear();
      });
    });
    this.ready.catch(() => {
      if (this.proc === proc) this.dispose();
    });
    return this.ready;
  }

  private async request(path: string): Promise<OcrLine[]> {
    await this.start();
    const id = this.nextId++;
    const reply = await new Promise<Reply>((ok, fail) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        // a hung engine is replaced, so the next request starts fresh
        this.dispose();
        fail(new Error('OCR took too long.'));
      }, this.timeoutMs);
      this.waiting.set(id, {
        ok: (r) => (clearTimeout(timer), ok(r)),
        fail: (e) => (clearTimeout(timer), fail(e)),
      });
      this.proc!.stdin.write(`${JSON.stringify({ id, path })}\n`);
    });
    if (reply.error) throw new Error(`OCR failed: ${reply.error}`);
    return (reply.lines ?? []).map((l) => ({ text: l.text, words: l.words ?? [] }));
  }
}

/** Starts the worker with Windows PowerShell; the script lives in the cache folder. */
export function powershellWorker(cacheDir: string): Spawn {
  return () => {
    const dir = join(cacheDir, 'ocr');
    mkdirSync(dir, { recursive: true });
    const script = join(dir, 'ocr-worker.ps1');
    writeFileSync(script, WORKER_SCRIPT, 'utf8');
    return spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script],
      {
        windowsHide: true,
      },
    );
  };
}
