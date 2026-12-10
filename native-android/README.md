# Tokyo After Dark Android development prototype

Development only. Uses the isolated HTTPS preview, not production. Capacitor 7, Node.js 20+, JDK 21 and Android SDK 35 required. The remote server URL is for development only, not a production distribution architecture.

From this directory run `npm install`, then `npm run android:init`. Copy `native-source/MainActivity.java` over `android/app/src/main/java/com/tokyoafterdark/dev/MainActivity.java` BEFORE building. Run `npm run android:sync`, then `npm run android:open`. In Android Studio build a debug APK. Do not distribute it to customers.

FLAG_SECURE protects the activity against ordinary Android screenshots and screen recording. Verify on a physical device, including app switcher and video playback. It does not protect browser access or external cameras. Existing web login and membership are reused; native authentication, navigation, app icons, production asset packaging, dependency locking, and backend app access enforcement remain unverified or pending. Do not add privileged native plugins to this remote-content prototype.
