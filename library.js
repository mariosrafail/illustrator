"use strict";

const shelf = document.querySelector("#book-shelf");
const coverTemplate = document.querySelector("#book-cover-template");
const reader = document.querySelector(".folio-reader");
const scene = reader.querySelector(".folio-scene");
const bookStage = reader.querySelector(".folio-book");
const openingCover = reader.querySelector(".folio-opening-cover");
const flight = reader.querySelector(".folio-flight");
const leftPage = reader.querySelector(".folio-left");
const rightPage = reader.querySelector(".folio-right");
const title = reader.querySelector("#folio-title");
const positionLabel = reader.querySelector(".folio-position");
const previous = reader.querySelector(".folio-previous");
const next = reader.querySelector(".folio-next");
const canvas = reader.querySelector(".folio-curl");
const scrollHint = reader.querySelector(".folio-scroll-hint");
const curl = new PageCurl(canvas, bookStage);
const mobile = matchMedia("(max-width: 640px), (max-width: 950px) and (max-height: 500px) and (pointer: coarse)");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const artworkCache = new Map();

let activeBook = null;
let position = 0;
let activeTurn = null;
let flightAnimation = null;
let coverMotion = null;
let pointer = null;
let returningToShelf = null;
let dimPointer = null;
let padSwipeSeen = false;
try {
  padSwipeSeen = sessionStorage.getItem("portfolio-pad-swipe") === "1";
} catch {
  // The hint still works for the current page when browser storage is disabled.
}

if (location.hash || reducedMotion.matches) {
  document.body.classList.remove("library-intro");
}

function addCover(container, book) {
  const cover = coverTemplate.content.cloneNode(true);
  cover.querySelector(".cover-title").textContent = book.title;
  cover.querySelector("img").src = book.cover;
  container.dataset.book = book.id;
  container.style.setProperty("--cover-tone", book.color);
  container.replaceChildren(cover);
}

for (const [order, book] of portfolioBooks.entries()) {
  const slot = document.createElement("li");
  slot.className = "book-slot";
  slot.style.setProperty("--book-order", order);
  const link = document.createElement("a");
  link.className = "shelf-book";
  link.href = `#${book.id}`;
  link.setAttribute("aria-haspopup", "dialog");
  addCover(link, book);
  link.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.pushState({ portfolioBook: book.id }, "", link.hash);
    syncBook();
  });
  slot.append(link);
  shelf.append(slot);
}

function getArtwork(page) {
  if (page?.type !== "image") return null;
  if (!artworkCache.has(page.src)) {
    const image = new Image();
    image.src = page.src;
    artworkCache.set(page.src, image);
  }
  return artworkCache.get(page.src);
}

function makeFolioCopy(page) {
  const copy = document.createElement("section");
  copy.className = "folio-copy";
  const heading = document.createElement("h3");
  heading.textContent = page.heading;
  const rule = document.createElement("span");
  rule.className = "folio-rule";
  rule.setAttribute("aria-hidden", "true");
  copy.append(heading, rule);
  if (page.text) {
    const paragraph = document.createElement("p");
    paragraph.textContent = page.text;
    copy.append(paragraph);
  }
  for (const { label, href, newTab } of page.links ?? []) {
    const link = document.createElement("a");
    link.className = "folio-contact";
    link.href = href;
    link.textContent = label;
    if (newTab) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
    copy.append(link);
  }
  return copy;
}

function pageContent(index) {
  return index === -1 ? activeBook.openingLeft : activeBook.pages[index];
}

function paintPage(panel, index) {
  if (panel.dataset.index === String(index)) return;
  panel.dataset.index = index;
  const page = pageContent(index);
  panel.replaceChildren();
  if (!page) return;

  if (page.type === "text") {
    panel.append(makeFolioCopy(page));
  } else if (page.type === "video") {
    const video = document.createElement("video");
    video.autoplay = true;
    video.loop = true;
    video.defaultMuted = true;
    video.muted = true;
    video.playsInline = true;
    video.setAttribute("aria-label", page.alt);
    video.src = page.src;
    panel.append(video);
  } else {
    const image = document.createElement("img");
    image.src = getArtwork(page).src;
    image.alt = page.alt;
    image.draggable = false;
    panel.append(image);
  }
}

function firstPage() {
  return mobile.matches && activeBook.openingLeft ? -1 : 0;
}

function spreadPages(page) {
  if (mobile.matches) return [null, page];
  return page === 0 ? [-1, page] : [page, page + 1];
}

function updateTouchScroll() {
  const scrollable = mobile.matches && rightPage.scrollHeight > rightPage.clientHeight;
  rightPage.toggleAttribute("data-scrollable", scrollable);
  scrollHint.hidden = !mobile.matches || !activeBook || padSwipeSeen ||
    scrollable || position >= activeBook.pages.length - 1;
}

function rememberPadSwipe() {
  padSwipeSeen = true;
  scrollHint.hidden = true;
  try {
    sessionStorage.setItem("portfolio-pad-swipe", "1");
  } catch {
    // The visit-local state already keeps the hint hidden.
  }
}

new ResizeObserver(updateTouchScroll).observe(rightPage);

function render() {
  const count = activeBook.pages.length;
  const step = mobile.matches ? 1 : 2;
  const start = firstPage();
  const [left, right] = spreadPages(position);
  const last = Math.min(right + 1, count);
  paintPage(leftPage, left);
  paintPage(rightPage, right);
  updateTouchScroll();
  if (!returningToShelf) {
    for (const video of bookStage.querySelectorAll("video")) {
      if (video.paused) video.play().catch(() => {});
    }
  }
  const visibleFrom = position - start + 1;
  const visibleThrough = last - start;
  const total = count - start;
  positionLabel.textContent = visibleThrough === visibleFrom
    ? "Page " + visibleThrough + " of " + total
    : "Pages " + visibleFrom + " & " + visibleThrough + " of " + total;
  previous.disabled = position === start;
  next.disabled = last === count;
  bookStage.toggleAttribute("data-can-turn-next", !next.disabled);
  bookStage.toggleAttribute("data-at-book-edge", previous.disabled || next.disabled);

  for (const page of activeBook.pages.slice(Math.max(0, position - step), position + 2 * step)) {
    getArtwork(page);
  }
}

function paintTextTexture(context, page, width, height) {
  const measure = document.createElement("div");
  measure.className = "folio-page folio-text-measure";
  measure.setAttribute("aria-hidden", "true");
  measure.style.width = width + "px";
  measure.style.height = height + "px";
  const copy = makeFolioCopy(page);
  measure.append(copy);
  bookStage.append(measure);

  const paper = measure.getBoundingClientRect();
  const range = document.createRange();
  for (const item of copy.children) {
    const rect = item.getBoundingClientRect();
    const x = rect.left - paper.left;
    const y = rect.top - paper.top;
    const style = getComputedStyle(item);
    const isRule = item.classList.contains("folio-rule");
    if (isRule || item.classList.contains("folio-contact")) {
      context.fillStyle = style.backgroundColor;
      context.beginPath();
      context.roundRect(x, y, rect.width, rect.height, Math.min(parseFloat(style.borderRadius), rect.height / 2));
      context.fill();
    }
    if (isRule) continue;

    const node = item.firstChild;
    const text = node.textContent;
    const lineHeight = parseFloat(style.lineHeight);
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    context.fillStyle = style.color;
    const metrics = context.measureText("0");
    let baseline = y + parseFloat(style.paddingTop) +
      (lineHeight + metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2;

    // Follow the rendered line breaks so the text does not shift when the sheet lifts.
    let first = 0;
    let lineX = x;
    let lastTop = null;
    for (let index = 0; index < text.length; index++) {
      range.setStart(node, index);
      range.setEnd(node, index + 1);
      const character = range.getBoundingClientRect();
      if (character.width === 0) continue;
      if (lastTop === null) {
        lastTop = character.top;
        lineX = character.left - paper.left;
      } else if (character.top - lastTop > lineHeight / 2) {
        context.fillText(text.slice(first, index).trim(), lineX, baseline);
        first = index;
        lastTop = character.top;
        lineX = character.left - paper.left;
        baseline += lineHeight;
      }
    }
    context.fillText(text.slice(first).trim(), lineX, baseline);
  }
  measure.remove();
}

function pageTexture(index, topBound) {
  const page = pageContent(index);
  const texture = document.createElement("canvas");
  const width = bookStage.clientWidth / (topBound ? 1 : 2);
  const height = bookStage.clientHeight;
  const density = Math.min(devicePixelRatio || 1, 1.5);
  texture.width = Math.round((topBound ? height : width) * density);
  texture.height = Math.round((topBound ? width : height) * density);
  const context = texture.getContext("2d");
  context.scale(density, density);
  if (topBound) {
    context.translate(0, width);
    context.rotate(-Math.PI / 2);
  }
  curl.paintPaper(context, width, height);
  if (page?.type === "text") {
    paintTextTexture(context, page, width, height);
  } else if (page) {
    const padding = parseFloat(getComputedStyle(rightPage).paddingLeft);
    const videoPanel = [leftPage, rightPage].find(panel => Number(panel.dataset.index) === index);
    const video = videoPanel?.querySelector("video");
    const picture = page?.type === "video" ? video : getArtwork(page);
    const pictureWidth = picture?.naturalWidth ?? picture?.videoWidth;
    const pictureHeight = picture?.naturalHeight ?? picture?.videoHeight;
    if (pictureWidth && pictureHeight && !(video && video.readyState < 2)) {
      const fit = Math.min((width - padding * 2) / pictureWidth, (height - padding * 2) / pictureHeight);
      const w = pictureWidth * fit;
      const h = pictureHeight * fit;
      context.drawImage(picture, (width - w) / 2, (height - h) / 2, w, h);
    }
  }
  curl.paintPaperGrain(context, width, height);
  return { texture };
}

function cancelTurn() {
  if (activeTurn?.frame != null) cancelAnimationFrame(activeTurn.frame);
  activeTurn = null;
  canvas.hidden = true;
  delete bookStage.dataset.grabbing;
}

function beginTurn(target) {
  const forward = target > position;
  const [left, right] = spreadPages(position);
  const [nextLeft, nextRight] = spreadPages(target);
  const frontIndex = forward ? right : left;
  const backIndex = forward ? nextLeft : nextRight;
  const turn = {
    target, forward, progress: 0, lift: 0, corner: 0, frame: null,
    front: pageTexture(frontIndex, false),
    back: pageTexture(backIndex, false)
  };
  activeTurn = turn;

  for (const [face, index] of [["front", frontIndex], ["back", backIndex]]) {
    const picture = getArtwork(activeBook.pages[index]);
    if (picture && !picture.complete) {
      picture.decode().then(() => {
        if (activeTurn !== turn) return;
        turn[face] = pageTexture(index, false);
        curl.draw(turn);
      }, () => {});
    }
  }

  for (const video of bookStage.querySelectorAll("video")) video.pause();
  if (forward) paintPage(rightPage, nextRight);
  else paintPage(leftPage, nextLeft);
  canvas.hidden = false;
  curl.draw(turn);
  return turn;
}

function settleTurn(turn, commit, { automatic = false, onSettled } = {}) {
  if (activeTurn !== turn) return;
  if (turn.frame !== null) cancelAnimationFrame(turn.frame);
  delete bookStage.dataset.grabbing;
  const from = turn.progress;
  const to = commit ? 1 : 0;
  const distance = Math.abs(to - from);
  const finish = () => {
    cancelTurn();
    if (commit) position = turn.target;
    render();
    onSettled?.();
  };
  if (distance < .012 || reducedMotion.matches) {
    finish();
    return;
  }

  let duration = turn.pad ? 155 + 385 * distance : (automatic ? 700 : 170 + 400 * distance);
  if (onSettled) duration = 100 + 180 * distance;
  const lift = turn.lift;
  let startTime;
  const drawFrame = now => {
    startTime ??= now;
    const elapsed = Math.min((now - startTime) / duration, 1);
    const eased = automatic
      ? (1 - Math.cos(elapsed * Math.PI)) / 2
      : 1 - Math.pow(1 - elapsed, 3);
    turn.progress = from + (to - from) * eased;
    turn.lift = lift * (1 - eased);
    curl.draw(turn);
    if (elapsed < 1) turn.frame = requestAnimationFrame(drawFrame);
    else finish();
  };
  turn.frame = requestAnimationFrame(drawFrame);
}

function adjacentPage(direction) {
  const target = direction > 0
    ? spreadPages(position)[1] + 1
    : Math.max(firstPage(), position - (mobile.matches ? 1 : 2));
  return target < activeBook.pages.length ? target : position;
}

function beginPadTurn(target, corner = -.3) {
  const forward = target > position;
  const frontIndex = forward ? position : target;
  const turn = {
    pad: true, target, forward, progress: 0, lift: 0, corner, frame: null,
    front: pageTexture(frontIndex, true),
    back: pageTexture(null, true)
  };
  activeTurn = turn;
  rightPage.querySelector("video")?.pause();
  if (forward) paintPage(rightPage, target);
  canvas.hidden = false;
  curl.draw(turn);

  const picture = getArtwork(pageContent(frontIndex));
  if (picture && !picture.complete) {
    picture.decode().then(() => {
      if (activeTurn !== turn) return;
      turn.front = pageTexture(frontIndex, true);
      curl.draw(turn);
    }, () => {});
  }
  return turn;
}

function queueTurnDraw(turn) {
  if (turn.frame !== null) return;
  turn.frame = requestAnimationFrame(() => {
    turn.frame = null;
    if (activeTurn === turn) curl.draw(turn);
  });
}

function turnPage(direction, { animate = true } = {}) {
  if (!activeBook || returningToShelf || coverMotion || (animate && activeTurn)) return;
  const target = adjacentPage(direction);
  if (target === position) return;
  clearBookMotion();
  if (!animate || reducedMotion.matches || !curl.context) {
    pointer = null;
    cancelTurn();
    position = target;
    render();
    return;
  }
  const turn = mobile.matches ? beginPadTurn(target) : beginTurn(target);
  settleTurn(turn, true, { automatic: true });
}


function clearBookMotion() {
  flightAnimation?.cancel();
  if (coverMotion?.frame != null) cancelAnimationFrame(coverMotion.frame);
  coverMotion = null;
  flightAnimation = null;
  flight.hidden = true;
  delete reader.dataset.inFlight;
  delete bookStage.dataset.opening;
  delete bookStage.dataset.folding;
  delete bookStage.dataset.coverDragging;
  delete bookStage.dataset.coverSide;
  delete bookStage.dataset.revealingFirstPage;
}

function beginCoverDrag(side) {
  delete bookStage.dataset.revealingFirstPage;
  bookStage.dataset.coverSide = side;
  bookStage.dataset.coverDragging = "";
  bookStage.dataset.folding = "";
  const folds = bookStage.getAnimations({ subtree: true })
    .filter(animation => animation.animationName?.startsWith("folio-"))
    .map(animation => {
      animation.pause();
      animation.currentTime = 0;
      return { animation, duration: animation.effect.getComputedTiming().endTime };
    });
  coverMotion = { folds, progress: 0, frame: null };
}

function drawCover(motion, progress) {
  motion.progress = progress;
  for (const { animation, duration } of motion.folds) {
    animation.currentTime = progress * duration;
  }
}

function settleCover(motion, destination, finish) {
  if (motion.frame !== null) cancelAnimationFrame(motion.frame);
  const from = motion.progress;
  const duration = 110 + 270 * Math.abs(destination - from);
  let start;
  const animate = now => {
    start ??= now;
    const time = Math.min(1, (now - start) / duration);
    drawCover(motion, from + (destination - from) * (1 - (1 - time) ** 3));
    if (time < 1) motion.frame = requestAnimationFrame(animate);
    else {
      motion.frame = null;
      finish();
    }
  };
  motion.frame = requestAnimationFrame(animate);
}

function unfoldBook() {
  clearBookMotion();
  bookStage.dataset.opening = "";
  bookStage.dataset.revealingFirstPage = "";
}

function readShelfPose(link) {
  const bounds = link.getBoundingClientRect();
  const cover = getComputedStyle(link);
  const slot = getComputedStyle(link.parentElement);
  const [originX, originY] = cover.transformOrigin.split(" ").map(parseFloat);
  const [perspectiveX, perspectiveY] = slot.perspectiveOrigin.split(" ").map(parseFloat);
  const width = parseFloat(cover.width);
  const height = parseFloat(cover.height);
  const tilt = cover.transform === "none" ? new DOMMatrix() : new DOMMatrix(cover.transform);
  const perspective = new DOMMatrix();
  perspective.m34 = -1 / parseFloat(slot.perspective);
  const pivotX = perspectiveX - link.offsetLeft;
  const pivotY = perspectiveY - link.offsetTop;
  // Carry the shelf's perspective and hinge into the dialog's coordinate space.
  const transform = new DOMMatrix().translate(pivotX, pivotY).multiply(perspective)
    .translate(originX - pivotX, originY - pivotY).multiply(tilt).translate(-originX, -originY);
  const corners = [[0, 0], [width, 0], [0, height], [width, height]]
    .map(([x, y]) => transform.transformPoint(new DOMPoint(x, y)));
  return {
    bounds, width, height, transform: transform.toString(),
    left: bounds.left - Math.min(...corners.map(point => point.x / point.w)),
    top: bounds.top - Math.min(...corners.map(point => point.y / point.w)),
    fontSize: getComputedStyle(link.querySelector(".cover-title")).fontSize
  };
}

function flyBook(book, source, { toShelf, finish, interruptedPose, backCover = false }) {
  const frame = reader.getBoundingClientRect();
  const sceneBounds = scene.getBoundingClientRect();
  const page = (backCover ? leftPage : rightPage).getBoundingClientRect();
  const closedLeft = toShelf ? page.left : sceneBounds.left + (sceneBounds.width - page.width) / 2;
  const shelfPose = {
    left: source.left - frame.left + "px",
    top: source.top - frame.top + "px",
    width: source.width + "px",
    height: source.height + "px",
    transform: source.transform,
    fontSize: source.fontSize,
    "--folio-flight-progress": "0"
  };
  const closedPose = {
    left: closedLeft - frame.left + "px",
    top: page.top - frame.top + "px",
    width: page.width + "px",
    height: page.height + "px",
    transform: "none",
    fontSize: getComputedStyle(openingCover.querySelector(".cover-title")).fontSize,
    "--folio-flight-progress": "1"
  };

  flightAnimation?.cancel();
  addCover(flight, book);
  flight.toggleAttribute("data-back-cover", backCover);
  if (backCover) {
    const back = document.createElement("span");
    back.className = "cover-front folio-flight-back";
    flight.append(back);
  }
  reader.dataset.inFlight = "";
  flight.hidden = false;

  const frames = toShelf ? [interruptedPose ?? closedPose, shelfPose] : [shelfPose, closedPose];
  const animation = flight.animate(frames, {
    duration: interruptedPose ? 300 : 440,
    easing: "cubic-bezier(.32,.08,.25,1)",
    fill: "both"
  });
  flightAnimation = animation;
  animation.onfinish = () => {
    if (flightAnimation === animation) finish();
  };
}

function openBookFromShelf(book, source) {
  const bounds = source?.bounds;
  const canLift = !reducedMotion.matches && bounds?.width > 0 && bounds.bottom > 0
    && bounds.top < window.innerHeight && typeof flight.animate === "function";
  if (canLift) reader.dataset.inFlight = "";
  if (!reader.open) reader.showModal();
  if (reducedMotion.matches) return;
  if (canLift) flyBook(book, source, { toShelf: false, finish: unfoldBook });
  else unfoldBook();
}

function finishBookReturn(returning) {
  if (returningToShelf !== returning) return;
  returningToShelf = null;
  activeBook = null;
  cancelTurn();
  clearBookMotion();
  delete reader.dataset.closing;
  reader.close();
  for (const panel of [leftPage, rightPage]) {
    panel.replaceChildren();
    delete panel.dataset.index;
  }
  returning.link?.removeAttribute("data-lifted");
  returning.link?.focus({ preventScroll: true });
}

function startBookReturn() {
  if (!activeBook || returningToShelf?.started) return;
  const returning = {
    started: true,
    link: shelf.querySelector(`a[data-book="${activeBook.id}"]`)
  };
  returningToShelf = returning;
  reader.dataset.closing = "";
  pointer = null;
  for (const video of bookStage.querySelectorAll("video")) video.pause();

  const finish = () => finishBookReturn(returning);
  if (reducedMotion.matches || !returning.link?.offsetWidth || typeof flight.animate !== "function") {
    finish();
    return;
  }

  if (flightAnimation) {
    const pose = getComputedStyle(flight);
    const { left, top, width, height, transform, fontSize } = pose;
    flyBook(activeBook, readShelfPose(returning.link), {
      toShelf: true, finish, interruptedPose: {
        left, top, width, height, transform, fontSize,
        "--folio-flight-progress": pose.getPropertyValue("--folio-flight-progress")
      }
    });
    return;
  }

  const returnClosedBook = () => {
    if (returningToShelf === returning) {
      flyBook(activeBook, readShelfPose(returning.link), {
        toShelf: true, finish, backCover: bookStage.dataset.coverSide === "back"
      });
    }
  };
  const foldBook = () => {
    if (returningToShelf !== returning) return;
    if (bookStage.hasAttribute("data-opening")) {
      const opening = bookStage.getAnimations({ subtree: true })
        .filter(animation => animation.animationName?.startsWith("folio-") && animation.currentTime > 0);
      for (const animation of opening) animation.reverse();
      Promise.allSettled(opening.map(animation => animation.finished)).then(returnClosedBook);
      return;
    }
    delete bookStage.dataset.revealingFirstPage;
    bookStage.dataset.folding = "";
    const folding = openingCover.getAnimations()[0];
    if (folding) folding.finished.then(returnClosedBook, () => {});
    else returnClosedBook();
  };

  if (coverMotion) settleCover(coverMotion, 1, returnClosedBook);
  else if (activeTurn) settleTurn(activeTurn, activeTurn.progress >= .5, { onSettled: foldBook });
  else foldBook();
}

function syncBook() {
  const book = portfolioBooks.find(item => `#${item.id}` === location.hash) ?? null;
  if (!book) {
    startBookReturn();
    return;
  }

  const wasClosing = returningToShelf?.started;
  returningToShelf = null;
  delete reader.dataset.closing;
  if (book === activeBook) {
    if (wasClosing) {
      cancelTurn();
      clearBookMotion();
      render();
    }
    return;
  }

  const previousLink = activeBook ? shelf.querySelector(`a[data-book="${activeBook.id}"]`) : null;
  previousLink?.removeAttribute("data-lifted");
  clearBookMotion();
  cancelTurn();
  pointer = null;
  activeBook = book;
  const link = shelf.querySelector(`a[data-book="${book.id}"]`);
  document.body.classList.remove("library-intro");
  const source = link && !reducedMotion.matches ? readShelfPose(link) : null;
  position = firstPage();
  delete leftPage.dataset.index;
  delete rightPage.dataset.index;
  title.textContent = book.title;
  reader.style.setProperty("--cover-tone", book.color);
  addCover(openingCover, book);
  render();
  link?.setAttribute("data-lifted", "");
  openBookFromShelf(book, source);
}

function exitReader() {
  if (!activeBook || returningToShelf) return;
  returningToShelf = { started: false };
  if (history.state?.portfolioBook === activeBook.id) {
    history.back();
  } else {
    history.replaceState(null, "", location.pathname + location.search);
    syncBook();
  }
}

function isDimTarget(target) {
  return !target.closest(".folio-book, .folio-flight, button, #folio-title, .folio-position");
}

reader.addEventListener("pointerdown", event => {
  dimPointer = event.isPrimary && event.button === 0 && pointer?.id !== event.pointerId && isDimTarget(event.target)
    ? { x: event.clientX, y: event.clientY }
    : null;
});
reader.addEventListener("pointercancel", () => { dimPointer = null; });
reader.addEventListener("click", event => {
  const start = dimPointer;
  dimPointer = null;
  if (start && event.detail && isDimTarget(event.target)
      && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 10) {
    exitReader();
  }
});

shelf.addEventListener("focusin", event => {
  if (event.target.matches(":focus-visible")) document.body.classList.remove("library-intro");
});
document.querySelector(".library-footer").addEventListener("animationend", () => {
  document.body.classList.remove("library-intro");
}, { once: true });

reader.querySelector(".folio-exit").addEventListener("click", exitReader);
reader.addEventListener("cancel", event => {
  event.preventDefault();
  exitReader();
});
previous.addEventListener("click", () => turnPage(-1, { animate: mobile.matches }));
next.addEventListener("click", () => turnPage(1, { animate: mobile.matches }));
openingCover.addEventListener("animationend", event => {
  if (event.target === openingCover && ["folio-fold-cover", "folio-fold-pad"].includes(event.animationName)
      && !returningToShelf?.started) delete bookStage.dataset.opening;
});
rightPage.addEventListener("animationend", event => {
  if (event.animationName === "folio-first-page-fade" && !returningToShelf?.started) {
    delete bookStage.dataset.revealingFirstPage;
  }
});
window.addEventListener("hashchange", syncBook);
window.addEventListener("popstate", syncBook);
reducedMotion.addEventListener("change", () => {
  if (!reducedMotion.matches) return;
  document.body.classList.remove("library-intro");
  if (returningToShelf?.started) finishBookReturn(returningToShelf);
  else clearBookMotion();
});
mobile.addEventListener("change", () => {
  if (!activeBook) return;
  if (returningToShelf?.started) {
    finishBookReturn(returningToShelf);
    return;
  }
  pointer = null;
  clearBookMotion();
  cancelTurn();
  if (mobile.matches && position === 0) position = firstPage();
  if (!mobile.matches) {
    position = Math.max(0, position);
    if (position > 0) position -= (position + 1) % 2;
  }
  delete leftPage.dataset.index;
  delete rightPage.dataset.index;
  render();
});
reader.addEventListener("keydown", event => {
  const back = event.key === "ArrowLeft" || (mobile.matches && event.key === "ArrowDown");
  const forward = event.key === "ArrowRight" || (mobile.matches && event.key === "ArrowUp");
  if (back || forward) {
    event.preventDefault();
    turnPage(back ? -1 : 1, { animate: mobile.matches });
  }
});

scene.addEventListener("pointerdown", event => {
  if (!activeBook || !event.isPrimary || event.button !== 0 || pointer || activeTurn || coverMotion || returningToShelf
      || reader.hasAttribute("data-in-flight") || bookStage.hasAttribute("data-opening")) return;
  const panel = event.target.closest(".folio-page");
  const firstSpread = previous.disabled;
  const finalSpread = next.disabled;
  const vertical = mobile.matches;
  const bounds = (panel ?? rightPage).getBoundingClientRect();
  const bookBounds = bookStage.getBoundingClientRect();
  const bottomEdge = !panel && (firstSpread || finalSpread) && event.clientX >= bookBounds.left && event.clientX <= bookBounds.right
    && event.clientY >= bookBounds.bottom && event.clientY <= bookBounds.bottom + 12;
  if ((!panel && !bottomEdge) || event.target.closest("a") || (vertical && panel?.hasAttribute("data-scrollable"))) return;

  const fraction = (event.clientX - bounds.left) / bounds.width;
  const heightFraction = (event.clientY - bounds.top) / bounds.height;
  pointer = {
    id: event.pointerId, x: event.clientX, y: event.clientY, width: bounds.width,
    height: bounds.height, time: performance.now(), fraction, vertical, firstSpread, finalSpread, bottomEdge,
    corner: vertical ? 1 - 2 * fraction : 2 * heightFraction - 1,
    direction: (vertical ? heightFraction < .24 : panel === leftPage) ? -1 : 1,
    turn: null
  };
  bookStage.setPointerCapture(event.pointerId);
});

function closingGesture(gesture, dx, dy) {
  if (gesture.turn || (!gesture.firstSpread && !gesture.finalSpread)) return null;
  const vertical = Math.abs(dy) > Math.abs(dx);
  if (!vertical && gesture.vertical) return null;
  const travel = vertical ? dy : dx;
  if (travel > 0 && gesture.firstSpread) return { vertical, direction: 1, cover: "front" };
  if (travel < 0 && gesture.finalSpread) return { vertical, direction: -1, cover: gesture.vertical ? "front" : "back" };
  return null;
}

bookStage.addEventListener("pointermove", event => {
  if (pointer?.id !== event.pointerId) return;
  const dx = event.clientX - pointer.x;
  const dy = event.clientY - pointer.y;
  if (!pointer.closing && Math.max(Math.abs(dx), Math.abs(dy)) >= 6) {
    pointer.closing = closingGesture(pointer, dx, dy);
    if (pointer.closing && !reducedMotion.matches) beginCoverDrag(pointer.closing.cover);
  }
  if (pointer.closing) {
    if (coverMotion) {
      const { vertical, direction } = pointer.closing;
      const travel = direction * (vertical ? dy : dx);
      const span = vertical ? pointer.height : pointer.width * 1.65;
      const fraction = Math.min(1, Math.max(0, travel / span));
      drawCover(coverMotion, Math.acos(1 - 2 * fraction) / Math.PI);
    }
    return;
  }
  if (pointer.bottomEdge) return;
  if (pointer.vertical) {
    if (!pointer.turn) {
      if (Math.abs(dy) < 7 || Math.abs(dy) <= Math.abs(dx) || reducedMotion.matches || !curl.context) return;
      pointer.direction = dy < 0 ? 1 : -1;
      const target = adjacentPage(pointer.direction);
      if (target === position) return;
      pointer.turn = beginPadTurn(target, pointer.corner);
      bookStage.dataset.grabbing = "";
    }
    const turn = pointer.turn;
    turn.progress = Math.min(1, Math.max(0, -dy * pointer.direction / (pointer.height * .7)));
    turn.lift = -dx;
    queueTurnDraw(turn);
    return;
  }
  if (!pointer.turn) {
    if (Math.abs(dx) < 6 || Math.abs(dx) <= Math.abs(dy) || reducedMotion.matches || !curl.context) return;
    const target = adjacentPage(pointer.direction);
    if (target === position || dx * pointer.direction >= 0) return;
    pointer.turn = beginTurn(target);
    const outside = pointer.direction > 0 ? pointer.fraction : 1 - pointer.fraction;
    pointer.turn.corner = pointer.corner * Math.min(1, Math.max(0, (outside - .52) / .32));
    bookStage.dataset.grabbing = "";
  }

  const turn = pointer.turn;
  const distance = -pointer.direction * dx;
  turn.progress = Math.min(.998, Math.max(0, distance / (pointer.width * 2)));
  turn.lift = dy;
  queueTurnDraw(turn);
});

bookStage.addEventListener("pointerup", event => {
  if (pointer?.id !== event.pointerId) return;
  const gesture = pointer;
  pointer = null;
  const dx = event.clientX - gesture.x;
  const dy = event.clientY - gesture.y;
  const closing = gesture.closing ?? closingGesture(gesture, dx, dy);
  if (closing) {
    const travel = closing.direction * (closing.vertical ? dy : dx);
    const span = closing.vertical ? gesture.height : gesture.width;
    const quick = travel > 46 && travel / (performance.now() - gesture.time) > .42;
    if (travel > span * .32 || quick) {
      if (gesture.vertical && closing.direction < 0) rememberPadSwipe();
      exitReader();
    } else if (coverMotion) {
      settleCover(coverMotion, 0, clearBookMotion);
    }
    return;
  }
  if (gesture.bottomEdge) return;
  if (gesture.vertical) {
    if (gesture.turn) {
      const travel = -dy * gesture.direction;
      const quick = travel > 45 && travel / (performance.now() - gesture.time) > .38;
      const commit = travel > 0 && (gesture.turn.progress > .28 || quick);
      if (commit && gesture.direction === 1) rememberPadSwipe();
      settleTurn(gesture.turn, commit);
    } else if (Math.abs(dy) > 40 && Math.abs(dy) > Math.abs(dx)) {
      if (dy < 0 && adjacentPage(1) !== position) rememberPadSwipe();
      turnPage(dy < 0 ? 1 : -1);
    } else if (Math.hypot(dx, dy) < 10) {
      turnPage(gesture.direction);
    }
    return;
  }
  const distance = -dx * gesture.direction;
  if (gesture.turn) {
    const quick = distance > 59 && distance / (performance.now() - gesture.time) > .46;
    settleTurn(gesture.turn, gesture.turn.progress > .37 || quick);
  } else if (Math.hypot(dx, dy) < 10) {
    turnPage(gesture.direction);
  } else if (distance > 42 && Math.abs(dx) > Math.abs(dy) && (reducedMotion.matches || !curl.context)) {
    turnPage(gesture.direction);
  }
});

function abortDrag(event) {
  if (pointer?.id !== event.pointerId) return;
  const turn = pointer.turn;
  pointer = null;
  if (coverMotion) settleCover(coverMotion, 0, clearBookMotion);
  else if (turn) settleTurn(turn, false);
}

bookStage.addEventListener("pointercancel", abortDrag);
bookStage.addEventListener("lostpointercapture", abortDrag);
syncBook();
