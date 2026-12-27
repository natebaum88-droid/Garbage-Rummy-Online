Garbage Rummy  |  Family box artwork

The game uses the family cover on the tuck box, the tin-can artwork on the card backs, and the matching square cover for the app icon. This release keeps the family portraits, number cards, game rules, bot behavior and seat selection.

To update an existing copy of the family portrait build, replace these files in the game root and redeploy the server.

index.html
server.js
sw.js
manifest.webmanifest
icon.svg
icon-192.png
icon-512.png
icon-maskable-512.png
apple-touch-icon.png
favicon-32.png

You can also deploy this full project with the existing hosting settings. Keep the current environment variables and any stored data. No new database step is needed for the art update. The start command is npm start after installing the dependencies with npm ci.

After deployment, refresh the page. If a saved Home Screen icon still shows the old art, open the current site in the browser and add a fresh shortcut. Some phones save the icon at install time.
