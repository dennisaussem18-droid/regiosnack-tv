/* Off by default. Only enable with an authorized direct HTTPS media URL.
   An ordinary Mediathek page URL is not a playable video URL. */
window.rsLiveStreamConfig = Object.freeze({
  enabled: false,
  source: "",
  title: "Weihnachtswunder · Live",
  startsAt: "2026-12-12T10:00:00+01:00",
  endsAt: "2026-12-16T21:45:00+01:00"
});
