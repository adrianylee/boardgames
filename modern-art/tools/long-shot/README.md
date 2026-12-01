# Capture Long Shot artwork

Run these commands from the repository root:

```sh
node modern-art/tools/long-shot/prepare.mjs
node modern-art/tools/long-shot/server.mjs
```

Open http://127.0.0.1:8963 and click **Capture all 16 artworks**. The tool writes the PNG files into `modern-art/public/art/long-shot/`. To revise one camera, change its preset in `prepare.mjs`, run preparation again, reload the page, choose the subject, and click **Capture selected artwork**.

The capture copy retains the original Long Shot scene, models, materials, and lighting. It adds a still-frame renderer and subject cameras. Horse portraits hide the other horses while keeping the original numbered horse, coat, silks, pose, and racecourse surroundings. The other subjects show the real duck, track, grandstand, podium, stables, tote board, clubhouse, and dice tray. No model is substituted with generated art.

The output is 900 by 700 pixels. The manifest records each source subject. `prepare.mjs` stops if the scene's integration markers change. It refreshes the capture source and presets but does not overwrite PNG files. Capturing deliberately replaces the selected screenshot.

The server binds only to loopback, accepts only the sixteen named PNG outputs, checks the file signature and size, and rejects foreign browser origins. Stop it after capturing. The playable table uses the saved assets and needs no capture server.
