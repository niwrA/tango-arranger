# Installation and display
Production must be served over HTTPS. On Android Chrome use Install Tango Arranger on the home workspace when available, or the browser menu. On iOS use Safari's Share > Add to Home Screen. Installation is optional; ordinary browser use remains supported.
Display preferences live on the home workspace and default to awake during practice/performance, normal timeout while arranging. The operating system can deny or revoke the lock. Fullscreen remains an explicit user action and uses the existing compact stage fallback.
## Cold offline launch

Open the production app once while connected. **Ready for offline launch** on Home means the browser has checked all the files needed to open the running release. You can then quit and reopen the Home Screen app offline and open songs saved on this device. No account is needed for local songs. Existing saved songs and imported setlists continue to use their existing storage. Keep portable .tango.zip or .tango.json backups: the OS/browser can remove website storage.

The build generates a versioned worker for the app's HTML, script/style chunks and install assets. Every file must match its build before installation succeeds. The worker does not fetch sample packs, cache cloud data, or force open tabs to update. Online startup still requests the latest page; loss of network falls back to the last complete cached version. A missing or mismatched update does not replace the previous complete cache. When switching builds, quit any other open Tango Arranger tabs/windows and reopen while connected so the new worker can take over. Explicit app update URLs still go to the server.

This is not a promise of offline sample playback, live synchronization, or streaming. Audio and newly fetched cloud copies remain separate from this readiness indicator. A new browser profile cannot install for the first time without a network connection.

## Review checklist
- npm run build; npm run test:regression
- Android Chrome over HTTPS: install, launch standalone, verify icons and song storage, dismiss install prompt without errors.
- iOS Home Screen: open online, wait for the readiness message, save a song locally, quit the app, switch on Airplane Mode, launch from the icon again and reopen that song. Test playback separately. Ordinary Safari launch and standalone storage are not interchangeable.
- Automated Chromium: npm run build and node --test tests/offline-launch-browser.mjs. The cold-launch case closes and relaunches the browser against the same profile; it is not physical iOS testing.
- Practice and performance: screen stays awake without playback; exit to home/arrange releases; background/return reacquires; toggle preference and reload.
- Unsupported/insecure context and battery saver: no exceptions or misleading active indicator; normal timeout.
- Verify narrow-screen toolbar and fullscreen exit, including switching between activities.
