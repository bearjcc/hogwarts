import { Server } from 'boardgame.io/server';
import HogwartsBattle from '../src/game/hogwartsBattle.js';

const PORT = Number(process.env.PORT ?? 8000);

const server = Server({
  games: [HogwartsBattle],
  origins: [/localhost:\d+$/, /127\.0\.0\.1:\d+$/],
});

server.run(PORT, () => {});
