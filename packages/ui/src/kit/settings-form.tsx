import { Box, Button } from '@mui/material';
import type { SettingField, SettingsSchema, SettingsValues } from '@divbelt/core';
import { useState } from 'react';
import { HotkeyInput, NumberSlider, Row, Select, TextInput, Toggle } from './controls';
import { Card, CardGrid } from './layout';

/** Renders a plugin's settings schema as cards of rows; each change saves at once. */
export function SettingsForm({
  schema,
  values,
  onChange,
  testIdPrefix = 'setting',
}: {
  schema: SettingsSchema;
  values: SettingsValues;
  onChange: (key: string, value: unknown) => void;
  testIdPrefix?: string;
}) {
  return (
    <CardGrid cols={1}>
      {schema.sections.map((s) => (
        <Card key={s.id} title={s.title}>
          {s.fields.map((f) => (
            <Row key={f.key} label={f.label} hint={f.hint} testId={`${testIdPrefix}-${f.key}`}>
              <FieldControl
                field={f}
                value={values[f.key]}
                onChange={(v) => onChange(f.key, v)}
                testId={`${testIdPrefix}-${f.key}-input`}
              />
            </Row>
          ))}
        </Card>
      ))}
    </CardGrid>
  );
}

function FieldControl({
  field,
  value,
  onChange,
  testId,
}: {
  field: SettingField;
  value: unknown;
  onChange: (v: unknown) => void;
  testId: string;
}) {
  switch (field.type) {
    case 'boolean':
      return <Toggle checked={Boolean(value)} onChange={onChange} label={field.label} testId={testId} />;
    case 'number':
      return (
        <NumberSlider
          value={typeof value === 'number' ? value : field.default}
          min={field.min}
          max={field.max}
          step={field.step ?? 1}
          unit={field.unit ?? ''}
          onChange={onChange}
        />
      );
    case 'select':
      return (
        <Select
          value={String(value ?? field.default)}
          options={field.options}
          onChange={onChange}
          testId={testId}
        />
      );
    case 'hotkey':
      return <HotkeyInput value={(value as string | null) ?? null} onChange={onChange} testId={testId} />;
    case 'string':
    case 'path':
      return (
        <DeferredText
          key={String(value ?? '')}
          value={String(value ?? '')}
          onCommit={onChange}
          placeholder={field.type === 'path' ? 'Automatic' : (field.placeholder ?? '')}
          testId={testId}
        />
      );
  }
}

/** A text field that saves on Enter or when it loses focus; a new stored value remounts it. */
function DeferredText({
  value,
  onCommit,
  placeholder,
  testId,
}: {
  value: string;
  onCommit: (v: string) => void;
  placeholder: string;
  testId: string;
}) {
  const [draft, setDraft] = useState(value);
  return (
    <Box onBlur={() => draft !== value && onCommit(draft)}>
      <TextInput
        value={draft}
        onChange={setDraft}
        placeholder={placeholder}
        testId={testId}
        onEnter={() => onCommit(draft)}
        width={320}
      />
    </Box>
  );
}

export function ResetButton({
  onReset,
  label = 'Reset to defaults',
}: {
  onReset: () => void;
  label?: string;
}) {
  return (
    <Button variant="outlined" size="small" onClick={onReset}>
      {label}
    </Button>
  );
}
