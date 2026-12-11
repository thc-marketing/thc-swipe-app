const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
process.chdir(__dirname);
const cli = path.join(__dirname,'node_modules','@capacitor','cli','bin','capacitor');
function cap(...args){execFileSync(process.execPath,[cli,...args],{stdio:'inherit'});}
if(!fs.existsSync('android/app/build.gradle')) cap('add','android');
const target='android/app/src/main/java/com/tokyoafterdark/dev/MainActivity.java';
if(!fs.existsSync(target)) throw new Error('Expected Android activity not found; check generated project.');
fs.copyFileSync('native-source/MainActivity.java',target);
// Apply a consistent native launcher mark and dark launch background.
const res='android/app/src/main/res';
const write=(name,content)=>{const dest=path.join(res,name);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,content);};
const mark='<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108"><path android:fillColor="#101010" android:pathData="M0,0H108V108H0Z"/><path android:fillColor="#00000000" android:strokeColor="#FF91C2" android:strokeWidth="2" android:pathData="M54,19 A35,35 0,1 1,54 89 A35,35 0,1 1,54 19"/><path android:fillColor="#E8C17B" android:pathData="M33,34H75V46H71L68,39H59V69L65,72V76H43V72L49,69V39H40L37,46H33Z"/></vector>';
write('drawable/tad_launcher.xml',mark);
const foreground=mark.replace('<path android:fillColor="#101010" android:pathData="M0,0H108V108H0Z"/>','').replace('viewportHeight="108">','viewportHeight="108"><group android:pivotX="54" android:pivotY="54" android:scaleX="0.88" android:scaleY="0.88">').replace('</vector>','</group></vector>');
write('drawable/tad_launcher_foreground.xml',foreground);
write('mipmap-anydpi-v26/tad_adaptive.xml','<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/tad_icon_background"/><foreground android:drawable="@drawable/tad_launcher_foreground"/></adaptive-icon>');
write('values/tad_icon_colors.xml','<resources><color name="tad_icon_background">#101010</color></resources>');
write('mipmap-anydpi/tad_adaptive.xml',mark);

const manifest='android/app/src/main/AndroidManifest.xml';
let xml=fs.readFileSync(manifest,'utf8');
xml=xml.replace(/android:icon="@mipmap\/ic_launcher"/g,'android:icon="@drawable/tad_launcher"').replace(/android:roundIcon="@mipmap\/ic_launcher_round"/g,'android:roundIcon="@drawable/tad_launcher"');
xml=xml.replace(/android:(icon|roundIcon)="[^"]*"/g,'android:$1="@mipmap/tad_adaptive"');
fs.writeFileSync(manifest,xml);
// Remove only the legacy generated XML; retain Capacitor's original PNG.
const legacySplash=path.join(res,'drawable/splash.xml');
if(fs.existsSync(legacySplash)&&fs.readFileSync(legacySplash,'utf8').includes('@drawable/tad_launcher')) fs.unlinkSync(legacySplash);
write('drawable/tad_splash.xml','<layer-list xmlns:android="http://schemas.android.com/apk/res/android"><item android:drawable="@android:color/black"/><item android:width="108dp" android:height="108dp" android:gravity="center" android:drawable="@drawable/tad_launcher"/></layer-list>');
const styles=path.join(res,'values/styles.xml');
let style=fs.readFileSync(styles,'utf8');
const launch=/(<style name="AppTheme.NoActionBarLaunch"[^>]*>)([\s\S]*?)(<\/style>)/;
if(!launch.test(style)) throw new Error('Launch theme not found');
style=style.replace(launch,(_,open,body,close)=>{
 body=body.replace(/<item\s+name="(?:windowSplashScreenBackground|windowSplashScreenAnimatedIcon|android:background)"[^>]*>[\s\S]*?<\/item>/g,'');
 return open+'\n        <item name="windowSplashScreenBackground">#17101C</item>\n        <item name="windowSplashScreenAnimatedIcon">@drawable/tad_launcher</item>\n        <item name="android:background">@drawable/tad_splash</item>'+body+close;
});
fs.writeFileSync(styles,style);

cap('sync','android');
 // Enable R8 for release builds only; preserve Capacitor bridge reflection.
 const gradlePath='android/app/build.gradle';
 let gradle=fs.readFileSync(gradlePath,'utf8');
 const releasePattern=/(release\s*\{[^{}]*?\bminifyEnabled\s+)false\b/;
 if(releasePattern.test(gradle)) gradle=gradle.replace(releasePattern,'$1true');
 else if(!/release\s*\{[^{}]*?\bminifyEnabled\s+true\b/.test(gradle)) throw new Error('Release minify setting not found; inspect app/build.gradle.');
 fs.writeFileSync(gradlePath,gradle);
 const rulesPath='android/app/proguard-rules.pro';
 const rules=fs.existsSync(rulesPath)?fs.readFileSync(rulesPath,'utf8'):'';
 const marker='# Tokyo After Dark bridge compatibility';
 if(!rules.includes(marker)) fs.appendFileSync(rulesPath,'\n'+marker+'\n-keepattributes RuntimeVisibleAnnotations,RuntimeInvisibleAnnotations,AnnotationDefault\n-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }\n-keepclassmembers class * { @com.getcapacitor.PluginMethod <methods>; }\n-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }\n');

console.log('Native security source applied and Android synchronized.');
