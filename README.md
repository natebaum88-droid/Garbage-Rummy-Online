# Garbage Rummy

The game includes the family character cards, new card back, opening tuck box and matching app icons for iPhone and Android.

## Updating a deployed game

The current file list is in [BOX-ART-UPDATE.txt](BOX-ART-UPDATE.txt). Earlier update notes describe their original releases. Back up your project and keep your existing hosting settings and data. When the table is empty, put the new files at the project root, commit them to the connected repository and deploy the latest commit in Render. Wait for Live, then refresh the game. The art update requires no database changes.

## Running the project

Use Node.js 18 or later. Run `npm ci`, then `npm start`. Run `npm test` for game and multiplayer checks. The existing social, account and voice options are covered in [SETUP.txt](SETUP.txt). Keep private keys in the server environment.
