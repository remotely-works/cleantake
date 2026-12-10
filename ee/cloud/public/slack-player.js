const video = document.querySelector("video");
const play = document.querySelector("button");
const status = document.querySelector('[role="status"]');

function showPlay() {
  play.hidden = Boolean(video.error);
}

function showError() {
  play.hidden = true;
  status.hidden = false;
}

video.addEventListener("playing", () => { play.hidden = true; });
video.addEventListener("pause", showPlay);
video.addEventListener("ended", showPlay);
video.addEventListener("error", showError);
play.addEventListener("click", () => video.play().catch(showError));

if (video.error) {
  showError();
} else {
  showPlay();
  if (new URLSearchParams(location.search).get("autoplay") === "1") {
    video.play().catch(showPlay);
  }
}
