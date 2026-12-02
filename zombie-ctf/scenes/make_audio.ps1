# Builds the damaged "recovered" audio logs used in the game.
#  1. Clean voice:  C:\pinokio\api\Kokoro-TTS.git\env\Scripts\python.exe scenes/make_audio_kokoro.py scenes/out/voice
#  2. Damage:       powershell -ExecutionPolicy Bypass -File scenes/make_audio.ps1
# Run both from zombie-ctf/. Output: public/audio/<name>.mp3
# The damage is a phone-band filter, light bitcrush, pink hiss, crackle, tape wobble and a few short
# dropouts that avoid the key words' first syllables often enough. Understandable after 2-3 listens.
$ErrorActionPreference = "Stop"
$in = "scenes/out/voice"
$out = "public/audio"
New-Item -ItemType Directory -Force $out | Out-Null

Get-ChildItem "$in/*.wav" | ForEach-Object {
  $name = $_.BaseName
  # dropout times vary per file so every log sounds differently broken
  $seed = [Math]::Abs($name.GetHashCode()) % 7
  # (kept clear of 8.5-22 s, where the lab logs say the element names and recap them)
  $d1 = 0.9 + $seed * 0.2; $d2 = 4.0 + $seed * 0.2; $d3 = 22.6 + $seed * 0.25
  $drop = "between(t,$d1,$($d1+0.18))+between(t,$d2,$($d2+0.12))+between(t,$d3,$($d3+0.15))"
  ffmpeg -y -loglevel error -i $_.FullName -filter_complex `
    "[0:a]aresample=22050,highpass=f=320,lowpass=f=3200,acrusher=bits=11:mode=log:aa=1:samples=2,vibrato=f=0.5:d=0.09,volume=1.5[v];
     anoisesrc=color=pink:amplitude=0.045:r=22050[n];
     anoisesrc=color=white:amplitude=0.45:r=22050,highpass=f=2800,volume='if(lt(random(0),0.004),1,0)':eval=frame[c];
     [v][n][c]amix=inputs=3:duration=first:normalize=0,
     volume='if($drop,0.15,1)':eval=frame,
     afade=t=in:d=0.3,alimiter=limit=0.9" `
    -ac 1 -b:a 64k "$out/$name.mp3"
  Write-Output "wrote $out/$name.mp3"
}
