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
cap('sync','android');
console.log('Native security source applied and Android synchronized.');
