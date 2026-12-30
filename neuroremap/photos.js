(() => {
  const viewer = document.getElementById('photo-view');
  if (!viewer || !viewer.showModal) return;

  const photos = Array.from(document.querySelectorAll('.emg .opening figure a, #hardware .photos a'));
  const enlarged = document.getElementById('large-photo');
  const caption = document.getElementById('photo-caption');
  const counter = document.getElementById('photo-number');
  let current = 0;

  function display(index) {
    current = (index + photos.length) % photos.length;
    const link = photos[current];
    enlarged.alt = link.querySelector('img').alt;
    enlarged.src = link.href;
    caption.textContent = link.nextElementSibling.textContent;
    counter.textContent = (current + 1) + ' / ' + photos.length;
  }

  photos.forEach((link, index) => {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      display(index);
      viewer.showModal();
    });
  });

  document.getElementById('photo-close').addEventListener('click', () => viewer.close());
  document.getElementById('photo-back').addEventListener('click', () => display(current - 1));
  document.getElementById('photo-forward').addEventListener('click', () => display(current + 1));
  viewer.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') display(current - 1);
    if (event.key === 'ArrowRight') display(current + 1);
  });
  viewer.addEventListener('click', event => {
    if (event.target !== viewer) return;
    const bounds = viewer.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) viewer.close();
  });
})();
