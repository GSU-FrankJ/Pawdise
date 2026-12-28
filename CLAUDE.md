# CLAUDE.md

Pawdise is a pixel room on the owner's own computer, and their cat lives in it. It plays the cat's real meows, cut out of the owner's videos, hangs the owner's photos on the wall, and follows the cat's real habits. It is for people who have a pet right now.

## Rules

- **Everything stays on this computer.** No accounts, no database, no uploads, no calls to outside services. The listening model and the font are part of the repository.
- **The server uses only what comes with Node.js.** It listens on loopback and answers only its own page (`isOwnPage` in `server/api.ts`). Anything new under `/api` or `/pet` stays behind that check.
- **Photos and videos are private.** Never commit them or anything made from them. `starlet/` is ignored by git for that reason. They also carry the location of the owner's home: never read, print or store it.
- **People are not part of this.** Never recognise, describe or draw them. If you need to look at one of the owner's photos yourself, paint the people over first, on this computer.
- **The owner's album is only read.** Pawdise writes to `~/Pawdise/<pet>/` and the temporary folder, nowhere else.
- **The owner knows the cat best.** What they decided about a habit or a sound beats whatever was measured, and is never overwritten.

## The cat

- A habit is something seen on at least three different days. After midnight still counts as the evening before.
- Clicking the cat always gets a meow. Calling mostly does not: it hears you, an ear shows it, and the rest of the cat acts as if nothing happened. That is on purpose.
- Sounds with a score of 0.6 or more are used right away. From 0.2 to 0.6 they are listed but off, because people imitate their cats while filming.
- The owner is outside the screen. When the cat comes to the owner, it comes to the front.

## Words on the page

- Chinese, short and plain. No pronoun for the cat, and no full stop after what it is doing: 在地上玩, 在看外面.
- `now` in a habit is shown as it is, so it is written the same way.

## Pixels

- The room is 320×180 and is only enlarged by whole numbers of screen pixels. So is the 12-pixel font (`fitFont` in `src/main.tsx`). Anything in between looks broken.
- Everything in the room is drawn in code with `Paper`. There are no image files.

## Where things are

```
server/
  cli.ts        the command line
  app.ts        answers every request: the pet's things first, then the page
  api.ts        /api and /pet
  photos.ts     lists the album, reads dates, makes JPEG copies of HEIC photos (macOS)
  pets.ts       ~/Pawdise/<pet>/: pet.json and voice/
shared/pet.ts   what is in pet.json, used by both sides
src/
  App.tsx       the page: room, buttons, and the two panels (Habits.tsx, Voice.tsx)
  Room.tsx      runs the room and everything in it that can be clicked
  wall.ts       picks the photos, useWall.ts hangs them, Polaroid.tsx shows one large
  life/cat.ts   decides what the cat does, knows nothing about drawing or sound
  pixel/        draws the room, the light and the cat
  voice/        finds meows in videos and plays them
public/         the listening model and the font, with their licenses
test/           run by node --test
```

## Commands

```bash
npm start -- <folder>   # build and open, http://localhost:4170
npm run dev             # http://localhost:4171, with PAWDISE_ALBUM and PAWDISE_PET
npm test
npm run typecheck
npm run format          # before committing
```

`?hour=21` shows the room at another time of day.

## Code style

- TypeScript everywhere, formatted with Prettier. Imports carry their `.ts` ending, because Node.js runs the server and the tests as they are.
- `async`/`await` rather than `.then()` chains.
- `PascalCase.tsx` for components, `camelCase.ts` for the rest.
- Small components. Loading and failing are always shown, never a blank page.
- No `console.log`.
- Comments only for what the code cannot say itself.
