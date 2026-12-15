# Local Android development

Install the development APK, then run this from the DISKARTECH project folder:

```powershell
npm run dev
```

Wait for **Android manifest ready. You can connect the phone now.** The command resolves Android's native runtime before starting Metro, then prepares the initial manifest so the phone does not have to wait for that cold request.

Connect the phone and PC to the same Wi-Fi. Open the current development-server address in the development app, using `http://<PC-Wi-Fi-IP>:8081`. After changing Wi-Fi, stop the old server and run the command again; it selects the current Wi-Fi address instead of reusing an old pinned IP.

Only one server uses port 8081. Running the command again detects the existing Expo server and exits with a message rather than launching a competing process. Keep the server's terminal open while editing.

The runtime override exists only in the local Metro child process. EAS build profiles keep the fingerprint policy in app.json. The helper resolves fresh native inputs on each start and does not persist a runtime override in the shell or .env.
