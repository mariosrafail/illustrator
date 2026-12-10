const eyes = Array.from(document.querySelectorAll('.eyes-wrapper .eye'), eye => ({
  eye,
  pupil: eye.querySelector('.pupil')
}));

const canFollowPointer = matchMedia('(any-hover: hover) and (prefers-reduced-motion: no-preference)');

document.addEventListener('pointermove', ({ clientX, clientY, pointerType }) => {
  if (!canFollowPointer.matches || pointerType === 'touch') return;

  for (const { eye, pupil } of eyes) {
    const rect = eye.getBoundingClientRect();
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    const reach = (eye.clientWidth - pupil.offsetWidth) * 0.39;
    const distance = Math.max(130, Math.hypot(dx, dy));

    pupil.style.setProperty('--look-x', `${dx * reach / distance}px`);
    pupil.style.setProperty('--look-y', `${dy * reach / distance}px`);
  }
});

function centerPupils() {
  for (const { pupil } of eyes) {
    pupil.style.removeProperty('--look-x');
    pupil.style.removeProperty('--look-y');
  }
}

document.documentElement.addEventListener('pointerleave', centerPupils);
window.addEventListener('blur', centerPupils);
canFollowPointer.addEventListener('change', centerPupils);
