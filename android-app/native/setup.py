# Adds Mr. Boom's native code and permissions to the generated Android project.
import glob, os, shutil
main = "android/app/src/main"
pkg = main + "/java/app/mrboom/assistant"
for f in glob.glob("native/*.java"):
    shutil.copy(f, pkg)

def edit(path, old, new):
    s = open(path).read()
    assert old in s, (path, old)
    open(path, "w").write(s.replace(old, new, 1))

perms = ["RECORD_AUDIO", "MODIFY_AUDIO_SETTINGS", "CAMERA", "POST_NOTIFICATIONS", "USE_EXACT_ALARM",
         "FOREGROUND_SERVICE", "FOREGROUND_SERVICE_MICROPHONE", "FOREGROUND_SERVICE_LOCATION",
         "ACCESS_COARSE_LOCATION", "ACCESS_FINE_LOCATION", "SYSTEM_ALERT_WINDOW"]
m = main + "/AndroidManifest.xml"
edit(m, "</manifest>", "".join(f'<uses-permission android:name="android.permission.{p}"/>\n' for p in perms)
     + '<queries><intent><action android:name="android.speech.RecognitionService"/></intent></queries>\n</manifest>')
edit(m, "</application>", '<service android:name=".WakeService" android:exported="false" android:foregroundServiceType="microphone"/>\n</application>')
edit("android/app/build.gradle", "dependencies {", "dependencies {\n    implementation 'net.java.dev.jna:jna:5.13.0@aar'\n    implementation 'com.alphacephei:vosk-android:0.3.47@aar'")

res = main + "/res"
shutil.rmtree(res + "/mipmap-anydpi-v26", ignore_errors=True)
for d in glob.glob(res + "/mipmap-*"):
    for name in ("ic_launcher.png", "ic_launcher_round.png"):
        shutil.copy("../icon-512.png", os.path.join(d, name))
