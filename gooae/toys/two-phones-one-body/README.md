# Two Phones, One Body — capacity demo

Open the same link on two phones. Pick Phone A (cyan) or Phone B (magenta),
tap Start camera: MediaPipe Pose runs on-device with a GOOAE skeleton overlay,
live fps / inference / visible-vs-occluded / wiggle / battery / session readouts,
camera flip, mirror, lite/full model, clap-sync flash with millisecond timestamp,
and a copyable session snapshot.

A third phone can pick Monitor (gold): it shows a 6-character room code,
cameras enter it to stream landmark points (never video) peer-to-peer over
WebRTC, and the monitor shows both phones' stats, two mini skeleton canvases,
a combined joint plot, and Flash-both with ack timestamps.

Per-phone capacity only — no fusion/triangulation yet. Nothing recorded,
nothing leaves the phone except landmark points to a paired monitor.
Close tab = exit. Cameras work standalone if pairing fails.

Built 2026-12-30 for the house's two Galaxy A17 5G treasures.
Study: Two-Phone Triangulation (volume, not cone).
