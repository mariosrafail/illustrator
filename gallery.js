const artwork = Array.from(document.querySelectorAll('.gallery-item > :is(img, video)'));
const galleryDialog = document.createElement('dialog');
galleryDialog.className = 'artwork-viewer';
galleryDialog.setAttribute('aria-label', 'Artwork preview');
galleryDialog.innerHTML = `
  <div class="artwork-viewer-frame">
    <form method="dialog">
      <button class="artwork-close" aria-label="Close preview" autofocus>×</button>
    </form>
    <div class="artwork-preview"></div>
    <div class="artwork-controls">
      <button type="button" class="artwork-prev" aria-label="Previous artwork">←</button>
      <span class="artwork-count" aria-live="polite"></span>
      <button type="button" class="artwork-next" aria-label="Next artwork">→</button>
    </div>
  </div>
`;
document.body.append(galleryDialog);

const preview = galleryDialog.querySelector('.artwork-preview');
const counter = galleryDialog.querySelector('.artwork-count');
let currentArtwork = 0;

function showArtwork(index) {
  currentArtwork = (index + artwork.length) % artwork.length;
  const fullSize = artwork[currentArtwork].cloneNode(true);

  if (fullSize instanceof HTMLVideoElement) {
    fullSize.controls = true;
    fullSize.loop = false;
  } else {
    fullSize.alt ||= `Artwork ${currentArtwork + 1}`;
  }

  preview.replaceChildren(fullSize);
  counter.textContent = `${currentArtwork + 1} / ${artwork.length}`;
}

artwork.forEach((media, index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'gallery-open';
  button.setAttribute('aria-label', `Open ${media.alt || `artwork ${index + 1}`}`);
  button.setAttribute('aria-haspopup', 'dialog');
  media.before(button);
  button.append(media);
  button.addEventListener('click', () => {
    showArtwork(index);
    galleryDialog.showModal();
  });
});

galleryDialog.querySelector('.artwork-prev').addEventListener('click', () => showArtwork(currentArtwork - 1));
galleryDialog.querySelector('.artwork-next').addEventListener('click', () => showArtwork(currentArtwork + 1));
galleryDialog.addEventListener('keydown', event => {
  if (event.target instanceof HTMLVideoElement) return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    showArtwork(currentArtwork + (event.key === 'ArrowLeft' ? -1 : 1));
  }
});
galleryDialog.addEventListener('click', event => {
  if (event.target === galleryDialog) galleryDialog.close();
});
galleryDialog.addEventListener('close', () => preview.replaceChildren());
