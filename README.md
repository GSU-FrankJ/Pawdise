# Pawdise

A little pixel home your cat lives in, on your own computer.

![An orange cat sitting on the rug of a pixel art room at dusk, with photos hanging on the wall](docs/room.png)

Point it at a folder with photos and videos of your cat, and leave it open next to your work.

- **The voice is real.** Pawdise listens through your videos, finds the meows and cuts them out. Click the cat to hear one.
- **So are the photos on the wall.** Six of them, different ones every time you open the page. Click one to see it large, with the day and time it was taken.
- **It hears you, and pretends not to.** Call, and an ear turns. Call again too soon and it shows you its back. Now and then it does come over.
- **The room keeps your hours.** There is sun on the floor in the afternoon and a lamp on at night, and the cat can follow the habits you know from your own.

There is no account and no database, and nothing you show it leaves your computer.

## Run it

You need [Node.js](https://nodejs.org) 22.18 or newer.

```bash
git clone https://github.com/GSU-FrankJ/Pawdise.git
cd Pawdise
npm install
npm start -- ~/Pictures/mochi
```

The room opens at http://localhost:4170. Your folder is only read, never changed. Leave it out and you still get the room, with a bare wall.

To give the cat its voice, open 声音 (sounds) on the page and let it go through the videos in your folder, or choose a few yourself.

| Option            | What it does                                 |
| ----------------- | -------------------------------------------- |
| `--pet <name>`    | which cat to open, if you have more than one |
| `--port <number>` | use another port than 4170                   |
| `--no-open`       | do not open the browser                      |

## What works so far

- Cats only. The room draws a cat, and the listener listens for one.
- Photos: JPG, PNG and WebP. HEIC, which iPhones save, works on macOS only.
- Videos: MOV, MP4, M4V and WebM, as long as your browser can open them.
- Only files directly inside the folder count, not those in folders within it.
- The page is in Chinese.
- It has been tried on macOS with a Chrome-like browser. Other systems should work but are untested.

Still to come: reading your cat's habits and coat from the photos. Until then you can write them down yourself.

## Your cat's folder

Everything Pawdise knows is in `~/Pawdise/<name>/`: a `pet.json`, and the meows in `voice/`. Copy that folder to take your cat to another computer. Set `PAWDISE_HOME` to keep it somewhere else.

You can edit `pet.json` by hand and reload the page. This is a black and white cat that naps on the bed after lunch:

```json
{
  "name": "Mochi",
  "coat": {
    "fur": "#f4efe6",
    "patch": "#3a343e",
    "eyes": "#b9b13c",
    "nose": "#d88f86",
    "marks": ["cap", "left-eye", "right-eye", "back", "tail"]
  },
  "habits": [
    {
      "id": "nap",
      "text": "下午在床上睡觉",
      "now": "蜷在床上，睡着了",
      "proof": "6 个下午",
      "parts": ["afternoon"],
      "spots": ["bed"],
      "pose": "curl",
      "days": 6
    }
  ],
  "photos": [
    { "name": "IMG_0001.HEIC", "focus": [0.1, 0.2, 0.7, 0.9] },
    { "name": "IMG_0002.HEIC", "hang": false }
  ]
}
```

- `marks` are patches of the second colour: `cap`, `left-eye`, `right-eye`, `lip`, `back`, `hip`, `tail`.
- `parts` are `morning` (from 6), `afternoon` (from 12), `evening` (from 18) and `night` (from midnight).
- `spots` are `desk`, `bed`, `window`, `sun`, `rug`, `scratcher`, `bowl`, and `near`, which is right in front of you.
- `pose` is one of `sit`, `back`, `loaf`, `curl`, `sprawl`, `bellyup`, `groom`, `eat`, `play`.
- `days` is on how many days you have seen it. The more days, the more often it happens in the room. With fewer than three habits, ordinary cat things fill the rest of the day.
- `photos` only needs the exceptions. `focus` says where the cat is, as left, top, right and bottom from 0 to 1, so the little picture on the wall shows the cat and not the sofa. `"hang": false` keeps a photo off the wall.

## How it finds a meow

A meow is short, has a clear pitch, and peaks well above where most people talk. That narrows a long video down to a few moments. A small model, running in your browser, then listens to each of them. What it is sure about is used right away. What it is not so sure about is listed for you to judge, because people like to imitate their cats while filming.

## Working on it

```bash
npm run dev         # http://localhost:4171, updates as you edit
npm test
npm run typecheck
npm run format
```

`npm run dev` reads the folder and the cat from `PAWDISE_ALBUM` and `PAWDISE_PET`. Add `?hour=21` to the address to see the room at another time of day.

## Thanks

- [CED-tiny](https://huggingface.co/mispeech/ced-tiny) (Apache 2.0) recognises the meows, running on [ONNX Runtime](https://onnxruntime.ai) (MIT).
- [Fusion Pixel](https://github.com/TakWolf/fusion-pixel-font) by TakWolf (OFL 1.1) is the font.

## License

Copyright (c) 2026 Feng Jiang. Free for personal and other noncommercial use, under the [PolyForm Noncommercial License 1.0.0](LICENSE). You may change it and pass it on, as long as the license and the copyright notice stay with it. Commercial use is not allowed.

The model and the font keep their own licenses, which are next to them in `public/`.
