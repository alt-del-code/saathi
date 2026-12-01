#!/bin/sh
# Records the demo-script lines with macOS's own Kannada (Soumya) and Tamil (Vani) voices,
# so the local ears (Whisper) can be tested without anyone speaking.
# Usage: sh test/make-test-audio.sh <out-dir>     (macOS + ffmpeg; add the voices in
# System Settings > Accessibility > Spoken Content > System voice > Manage voices)
set -e
D="${1:-/tmp/saathi-test-audio}"
mkdir -p "$D"
: > "$D/lines.txt"
i=0
while IFS='|' read -r v lang text; do
  i=$((i + 1))
  f=$(printf "%02d_%s" "$i" "$lang")
  say -v "$v" -o "$D/$f.aiff" "$text"
  ffmpeg -nostdin -loglevel error -y -i "$D/$f.aiff" -af "apad=pad_dur=2" -ar 16000 -ac 1 "$D/$f.wav"
  echo "$f|$lang|$text" >> "$D/lines.txt"
done <<'LINES'
Soumya|kn|ಹೌದು, ಸರಿ.
Soumya|kn|ನನ್ನ ಹೆಸರು ಲಕ್ಷ್ಮಮ್ಮ.
Soumya|kn|ಅರವತ್ತೆರಡು.
Soumya|kn|Fever ಬಂದಿದೆ, ಮೈ ಕೈ ನೋವು.
Soumya|kn|ಮೂರು ದಿನ ಆಯ್ತು.
Soumya|kn|ಕೆಮ್ಮು ಇಲ್ಲ, ವಾಂತಿ ಇಲ್ಲ. ನೀರು ಸ್ವಲ್ಪ ಕಮ್ಮಿ ಕುಡೀತಿದೀನಿ.
Soumya|kn|ಈ fever tablet ಊಟಕ್ಕೆ ಮುಂಚೆ ತಗೋಬೇಕಾ, ಆಮೇಲಾ?
Vani|ta|சரிங்க. நாய் கடிச்சிருச்சு, கால்ல ரத்தம் வருது.
Vani|ta|ரெண்டு நாளா காய்ச்சல், தலைவலி.
LINES
echo "Wrote $i recordings to $D"
