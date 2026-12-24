---
title: "Flight World"
date: 2026-12-24
description: "Pick a flight that is in the air right now and follow it through a 3D world built from open data."
cover: "/img/claude/flight-world-cover.webp"
tags: ["claude", "3d", "open data", "aviation"]
---

![An airliner over a lake between brown mountains near Queenstown, New Zealand](/img/claude/flight-world-cover.webp)

Flight World opens in a browser and drops you in behind a real aircraft. The position comes from live tracking, the ground from terrain and satellite data, and the clouds from weather satellites. There is nothing to install and no account.

**[Open Flight World →](https://flight-world.tedlango.workers.dev)** It runs best on a computer. When live positions are not available it plays a recorded flight, and you can also [start with a recorded one](https://flight-world.tedlango.workers.dev/?recorded).

## What to try

- **Search a flight number**, or press **Surprise me**.
- Press **T** for "Take me to": a sunset, a storm, or a landing happening now.
- Open **Journeys** and choose London to Innsbruck, then press **4** for the cockpit.
- Press **F** and let it film the flight for you.

![A live flight climbing over the Alps near Innsbruck at sunrise, with peaks named](/img/claude/live-alps.webp)

## How it was built

The first commit was at 8:13 on a December evening. A flight was moving over real terrain 35 minutes later, and the version online now was finished at about 2:40 the next morning. I set the direction, tested the early versions, and then went to bed. Claude worked through the rest of the list overnight.

1. **One plan first.** Claude wrote a short design and a shared set of rules, so that separate parts would fit together.
2. **Several agents at once.** Different Claude agents took the aircraft, storms, nearby traffic, sound and interface, each in its own part of the code. One session joined the pieces.
3. **Aircraft from a table.** The 103 aircraft models were not drawn by hand. Claude wrote a program for Blender that builds each one from a row of dimensions, including flaps and landing gear that move.
4. **Looking, not only testing.** The code has 286 automated tests, but most visual problems showed up in screenshots. Claude took them on a real graphics card, looked at them, and fixed what it saw.
5. **A separate critic.** An agent that had not built anything reviewed the app and listed its 15 biggest problems. Most were fixed that night.

![Runway and city lights at Los Angeles at night, with other aircraft on approach](/img/claude/los-angeles-night.webp)

## What went wrong

- Single bad pixels spread until they blacked out the whole view.
- Heavy testing made one imagery provider refuse requests, and the ground turned white. The app now has backup sources.
- Two agents were working in the same folder when a cleanup command removed their files. The files were restored, and the lesson is to give each agent its own copy.

## What is real and what is estimated

| Real data | Simulated or estimated |
|---|---|
| Aircraft position, altitude, speed and type, about 10 seconds behind live | Bank, flaps, landing gear and cockpit readings, worked out from the flight path |
| Terrain, satellite imagery and building outlines | Building fronts, lit windows and road traffic |
| Where the clouds are, from satellite pictures 20 to 60 minutes old | The shape of each cloud |
| Sun, moon and stars for that time and place | The path after the last position report, labeled "estimated" |

![The cockpit view on the approach to Innsbruck, with instruments and snowy mountains](/img/claude/innsbruck-cockpit.webp)

## What still needs work

- The free tracking feed allows about 500 requests a day, shared by everyone using the app.
- Oceans and some countries have few or no receivers, so flights there can go missing.
- It has been tested at phone size, but not on an actual phone.

## Open data behind it

Flight positions come from [adsb.lol](https://www.adsb.lol), terrain and imagery from [Mapterhorn](https://mapterhorn.com), and buildings and runways from [OpenStreetMap](https://www.openstreetmap.org/copyright). Weather comes from Open-Meteo, NOAA, EUMETSAT and RainViewer. The app lists every source under "data credits".
