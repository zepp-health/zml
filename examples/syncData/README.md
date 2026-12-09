# ZML Health Sync

Set the base URL of your own server in [const.js](page/common/home/const.js). The example sends heart-rate readings to `/hr` and valid position updates to `/pos`. The URL is blank by default.

Open either screen and press **sync data** to begin measuring and uploading. Leaving the screen stops measurement.

For a local test, run `node examples/test-server.mjs <Mac LAN IP>` from the repository root. Put the printed base URL in `const.js`, keep the phone on the same reachable network, and rebuild the example. The server reports valid `/hr` and `/pos` uploads without storing the readings.
