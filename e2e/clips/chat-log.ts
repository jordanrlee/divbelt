import type { Clip } from '../clip-kit';

export const clip: Clip = {
  id: 'chat-log',
  async run(c) {
    await c.say('1. Open Chat log');
    await c.hold(900);
    await c.open('tool:chat-log/chat');
    await c.say('2. Chat from the game shows up here, grouped by person', []);
    c.log(
      '@From Buyer_One: Hi, I would like to buy your Divine Orb listed for 1 exalted in Standard (stash tab "~price"; position: left 1, top 2)',
      '@To Buyer_One: Sure, one moment',
      '%Carrylead: Party up, run starts in two minutes',
      '&<CARRY> Guildie: anyone up for a boss kill?',
    );
    await c.page.getByTestId('chat-convo-whisper:buyer_one').waitFor({ timeout: 15_000 });
    await c.say('Whispers, party and guild chat', ['chat-convo-list']);
    await c.hold(2500);
    await c.say('3. Click a conversation to read it and reply', ['chat-convo-whisper:buyer_one']);
    await c.click('chat-convo-whisper:buyer_one');
    await c.hold(4000);
  },
};
