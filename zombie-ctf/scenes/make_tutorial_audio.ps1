# Builds the damaged "Dr. Marsh" audio log for the training room.
# Placeholder voice = Windows built-in TTS. Swap the clean WAV for a Pinokio voice later and
# re-run only the SoX/ffmpeg part.
# Run from zombie-ctf/:  powershell -ExecutionPolicy Bypass -File scenes/make_tutorial_audio.ps1
$ErrorActionPreference = "Stop"
$out = "scenes/out"
New-Item -ItemType Directory -Force $out | Out-Null
New-Item -ItemType Directory -Force "public/rooms/tutorial" | Out-Null

Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.SelectVoice("Microsoft Zira Desktop")
$s.Rate = -2
$ssml = @"
<speak version="1.0" xml:lang="en-US">
  Recovery log. This is Doctor Evelyn Marsh.
  <break time="600ms"/> Someone used the Director's override. <break time="400ms"/> The cold storage is gone.
  <break time="800ms"/> I've sealed the induction bay. <break time="500ms"/>
  If you're hearing this, <break time="300ms"/> the door code ends in <break time="350ms"/> seven.
  <break time="700ms"/> Seven. <break time="900ms"/> Don't let anyone <break time="200ms"/> follow you out.
</speak>
"@
$s.SetOutputToWaveFile("$out/marsh_clean.wav")
$s.SpeakSsml($ssml)
$s.Dispose()

# Damage it: telephone band-pass, light bitcrush, crackle, dropouts, tape wobble.
# Still understandable if you listen 2-3 times.
ffmpeg -y -loglevel error -i "$out/marsh_clean.wav" -filter_complex `
  "[0:a]aresample=22050,highpass=f=380,lowpass=f=2900,acrusher=bits=10:mode=log:aa=1:samples=2,vibrato=f=0.6:d=0.12,volume=1.6[v];
   anoisesrc=color=pink:amplitude=0.06:r=22050[n];
   anoisesrc=color=white:amplitude=0.5:r=22050,highpass=f=3000,volume='if(lt(random(0),0.004),1,0)':eval=frame[c];
   [v][n][c]amix=inputs=3:duration=first:normalize=0,
   volume='if(between(t,3.1,3.35)+between(t,6.6,6.75)+between(t,11.2,11.32)+between(t,21.38,21.5),0.12,1)':eval=frame,
   alimiter=limit=0.9" `
  -ac 1 -b:a 64k "public/rooms/tutorial/marsh_log.mp3"
Write-Output "wrote public/rooms/tutorial/marsh_log.mp3"
