
"use strict";

class PageCurl {
  constructor(canvas, book) {
    this.canvas = canvas;
    this.book = book;
    this.context = canvas.getContext("2d", { alpha: true });
    this.surfaces = [document.createElement("canvas"),document.createElement("canvas")];
    const style = getComputedStyle(book);
    this.paperColor = style.getPropertyValue("--paper").trim();
    this.paperGrainOpacity = Number(style.getPropertyValue("--paper-grain-opacity"));
    this.paperImage = new Image();
    this.paperImage.src = "images/folio-paper.webp";
  }

  paintPaper(context, width, height) {
    context.fillStyle = this.paperColor;
    context.fillRect(0, 0, width, height);
  }

  paintPaperGrain(context, width, height) {
    const paper = this.paperImage;
    const pattern = paper.complete && paper.naturalWidth && context.createPattern(paper, "repeat");
    if (!pattern) return;
    context.save();
    context.globalCompositeOperation = "multiply";
    context.globalAlpha = this.paperGrainOpacity;
    context.fillStyle = pattern;
    context.fillRect(0, 0, width, height);
    context.restore();
  }

  resize(topBound) {
    const canvas = this.canvas;
    const density = Math.min(window.devicePixelRatio || 1, 1.75);
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const pixelWidth = Math.round(width * density);
    const pixelHeight = Math.round(height * density);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    this.context.setTransform(density, 0, 0, density, 0, 0);
    this.context.clearRect(0, 0, width, height);
    if (topBound) {
      // Run the same mesh along the vertical axis, with its hinge at the rings.
      this.context.translate(width, 0);
      this.context.rotate(Math.PI / 2);
      return {
        width: height, height: width,
        x: (height - this.book.clientHeight) / 2,
        y: (width - this.book.clientWidth) / 2
      };
    }
    return {
      width, height,
      x: (width - this.book.clientWidth) / 2,
      y: (height - this.book.clientHeight) / 2
    };
  }

  draw(turn) {
    if (!this.context) return;
    const context = this.context;
    const topBound = turn.pad;
    const canvas = this.resize(topBound);
    const travel = Math.min(1, Math.max(0, turn.progress));
    const progress = topBound && !turn.forward ? 1 - travel : travel;
    if (!(canvas.width && canvas.height)) return;
    if (topBound && progress === 1) return;
    const pageW = topBound ? this.book.clientHeight : this.book.clientWidth / 2;
    const pageH = topBound ? this.book.clientWidth : this.book.clientHeight;
    const forward = topBound || turn.forward;
    const sign = forward ? 1 : -1;
    const hinge = canvas.x + (topBound ? 0 : pageW);
    const wave = Math.sin(Math.PI * progress);
    const bend = (topBound ? 2.25 : 1.32) * wave;
    // Moving the free edge moves the whole leaf, while the bend changes across its width.
    const mean = Math.acos(1 - 2 * progress);
    const twist = (turn.corner * .19 + Math.max(-.25, Math.min(.25, turn.lift / pageH))) * wave;
    const lift = Math.max(-pageH * .15, Math.min(pageH * .15, turn.lift)) * wave;
    const edge = Math.min(1,Math.max(0,(Math.abs(turn.corner)-.35)/.56));
    const grip = edge*edge*(3-2*edge);
    const bottom = turn.corner > 0;
    const bands = topBound ? 22 : 28;
    const rows = grip > .12 ? (topBound ? 7 : 10) : 4;
    const grid = [];
    for (let iy = 0; iy <= rows; iy++) {
      const v = iy / rows;
      const centerY = v - .5;
      const start = mean - bend / 2 + twist * centerY * 2;
      const awayFromGrip = bottom ? 1-v : v;
      // The caught edge follows the drag. The opposite edge stays on the stack longer.
      const rowProgress = Math.pow(progress,1+2.65*Math.pow(awayFromGrip,1.3));
      const roll = grip ? this.cornerRoll(rowProgress) : null;
      const nearGrip = Math.pow(1-awayFromGrip,1.65);
      const points = [];
      for (let ix = 0; ix <= bands; ix++) {
        const u = ix / bands;
        const angle = start + bend * u;
        let x = bend > .0001 ? (Math.sin(angle) - Math.sin(start)) / bend : Math.cos(start) * u;
        let depth = bend > .0001 ? (Math.cos(start) - Math.cos(angle)) / bend : Math.sin(start) * u;
        if (roll) {
          const arc = u <= roll.flat ? 0 : Math.min(u-roll.flat,roll.length);
          const tail = Math.max(0,u-roll.flat-roll.length);
          const phi = roll.length > 0 ? roll.angle * arc / roll.length : 0;
          const radius = roll.angle > .0001 ? roll.length / roll.angle : 0;
          const curvedX = radius ? radius * Math.sin(phi) : arc;
          const curvedZ = radius * (1-Math.cos(phi));
          const cornerX = Math.min(u,roll.flat) + curvedX + tail*Math.cos(roll.angle);
          const cornerZ = curvedZ + tail*Math.sin(roll.angle);
          x += (cornerX-x)*grip;
          depth += (cornerZ-depth)*grip;
        }
        const edgeWeight = Math.pow(u,1.6);
        const peel = (bottom ? -1 : 1) * pageW*.28*grip*nearGrip*edgeWeight*Math.pow(wave,.85);
        const pull = edgeWeight*lift*(1-grip*(1-nearGrip))*(1+centerY*turn.corner*.5);
        points.push({
          x: hinge + sign * pageW * x,
          y: canvas.y + pageH * (.5 + centerY * (1 + depth*.08))
            + pull + peel - depth*wave*pageW*.038,
          depth, u, v
        });
      }
      grid.push(points);
    }
    const shadowEdge = topBound ? Math.max(...grid[Math.floor(rows / 2)].map(point => point.x)) : hinge;
    this.fitAcross(grid, canvas.y, pageH, topBound);
    this.shadow(canvas.x, canvas.y, topBound ? pageW : pageW * 2, pageH, shadowEdge, sign, pageW, wave);
    const cells = [];
    for (let iy = 0; iy < rows; iy++) {
      for (let ix = 0; ix < bands; ix++) {
        const a = grid[iy][ix], b = grid[iy][ix + 1], c = grid[iy + 1][ix + 1], d = grid[iy + 1][ix];
        const surface = (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x);
        const facingFront = surface * sign > 0;
        cells.push({ a, b, c, d, facingFront, depth: (a.depth + b.depth + c.depth + d.depth) / 4 });
      }
    }
    cells.sort((a,b) => a.depth - b.depth);
    const lighting = {mean,bend,wave,corner:grip*Math.sign(turn.corner)};
    const front = this.illuminatedPaper(turn.front,forward,true,lighting);
    const back = this.illuminatedPaper(turn.back,forward,false,lighting);
    for (const cell of cells) {
      this.paintCell(cell,cell.facingFront ? front : back,forward);
    }
    if (topBound && progress > .76) {
      context.globalCompositeOperation = "destination-in";
      context.fillStyle = "rgba(0,0,0," + (1 - progress) / .24 + ")";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.globalCompositeOperation = "source-over";
    }
  }

  cornerRoll(progress) {
    // A flat section, a circular fold and a free flap form one continuous cross-section.
    // Solve the fold angle so the free tip stays at the position specified by the drag.
    const flat = .58*Math.pow(1-progress,1.55);
    const length = Math.min(.13+.31*Math.sin(Math.PI*progress),1.85*(1-progress-flat));
    const tail = 1-flat-length;
    const target = 1-2*progress;
    let low = 0, high = Math.PI;
    for (let i=0; i<12; i++) {
      const angle = (low+high)/2;
      const tip = flat + length*Math.sin(angle)/angle + tail*Math.cos(angle);
      if (tip > target) low = angle;
      else high = angle;
    }
    return {flat,length,angle:(low+high)/2};
  }

  fitAcross(grid,paperTop,paperHeight,topBound) {
    let top = paperTop - 8;
    let bottom = paperTop + paperHeight + 8;
    if (!topBound) {
      const paper = this.book.getBoundingClientRect();
      const stage = this.book.parentElement.getBoundingClientRect();
      top = paperTop - Math.max(0,paper.top-stage.top-4);
      bottom = paperTop + paperHeight + Math.max(0,stage.bottom-paper.bottom-4);
    }
    let factor = 1;
    for (const point of grid.flat()) {
      const baseline = paperTop + point.v*paperHeight;
      if (point.y < top) factor = Math.min(factor,(baseline-top)/(baseline-point.y));
      if (point.y > bottom) factor = Math.min(factor,(bottom-baseline)/(point.y-baseline));
    }
    if (factor === 1) return;
    for (const point of grid.flat()) {
      const baseline = paperTop + point.v*paperHeight;
      point.y = baseline + (point.y-baseline)*factor;
    }
  }

  shadow(x, y, width, height, hinge, direction, pageW, wave) {
    if (wave < .01) return;
    const ctx = this.context;
    const spread = pageW * (.07 + wave * .10);
    const center = hinge + direction * pageW * .07;
    const glow = ctx.createLinearGradient(center - spread, 0, center + spread, 0);
    glow.addColorStop(0, "transparent");
    glow.addColorStop(.51, "rgba(19,15,12," + wave * .06 + ")");
    glow.addColorStop(.68, "rgba(19,15,12," + wave * .028 + ")");
    glow.addColorStop(1, "transparent");
    ctx.fillStyle = glow;
    ctx.fillRect(x, y, width, height);
  }

  illuminatedPaper(picture,forward,front,{mean,bend,wave,corner}) {
    if (!picture) return null;
    const surface = this.surfaces[front ? 0 : 1];
    const image = picture.texture ?? picture.image;
    const sourceWidth = image?.naturalWidth ?? image?.width;
    const sourceHeight = image?.naturalHeight ?? image?.height;
    const ready = sourceWidth && sourceHeight && image.complete !== false;
    const width = ready ? Math.min(sourceWidth,900) : 180;
    const height = ready ? Math.round(sourceHeight*width/sourceWidth) : 255;
    if (surface.width !== width) surface.width = width;
    if (surface.height !== height) surface.height = height;
    const ctx = surface.getContext("2d");
    if (ready) ctx.drawImage(image,0,0,width,height);
    else {
      this.paintPaper(ctx, width, height);
      this.paintPaperGrain(ctx, width, height);
    }
    const mirrored = forward !== front;
    const tilt = corner*(mirrored ? -1 : 1)*height*.16;
    const light = ctx.createLinearGradient(0,height/2-tilt,width,height/2+tilt);
    for (let i=0; i<=12; i++) {
      const alongTexture = i/12;
      const alongPaper = mirrored ? 1-alongTexture : alongTexture;
      const tangent = mean-bend/2+bend*alongPaper;
      const foldShade = (1 - Math.abs(Math.cos(tangent))) ** 3;
      const shade = wave * foldShade * (front ? .085 : .115);
      light.addColorStop(alongTexture,"rgba(28,22,18," + shade + ")");
    }
    ctx.fillStyle = light;
    ctx.fillRect(0,0,width,height);
    return surface;
  }

  paintCell(cell,image,forward) {
    if (!image) return;
    const {a,b,c,d,facingFront} = cell;
    if (Math.abs(b.x-a.x) + Math.abs(c.x-d.x) <= .12) return;
    const mirrored = forward !== facingFront;
    const source = point => [(mirrored ? 1-point.u : point.u)*image.width,point.v*image.height];
    this.textureTriangle(image,a,b,c,source(a),source(b),source(c));
    this.textureTriangle(image,a,c,d,source(a),source(c),source(d));
  }
  textureTriangle(image, p0, p1, p2, t0, t1, t2) {
    const tx1=t1[0]-t0[0], ty1=t1[1]-t0[1];
    const tx2=t2[0]-t0[0], ty2=t2[1]-t0[1];
    const determinant = tx1*ty2-tx2*ty1;
    if (!determinant) return;
    const dx1=p1.x-p0.x, dy1=p1.y-p0.y;
    const dx2=p2.x-p0.x, dy2=p2.y-p0.y;
    const a=(dx1*ty2-dx2*ty1)/determinant, b=(dy1*ty2-dy2*ty1)/determinant;
    const c=(dx2*tx1-dx1*tx2)/determinant, d=(dy2*tx1-dy1*tx2)/determinant;
    const e=p0.x-a*t0[0]-c*t0[1], f=p0.y-b*t0[0]-d*t0[1];
    const ctx=this.context;
    const points=[p0,p1,p2];
    const winding = Math.sign(dx1*dy2-dx2*dy1);
    if (!winding) return;
    ctx.save();
    ctx.beginPath();
    for (const [i,p] of points.entries()) {
      const prior=points[(i+2)%3], next=points[(i+1)%3];
      const edgeA=Math.hypot(p.x-prior.x,p.y-prior.y);
      const edgeB=Math.hypot(next.x-p.x,next.y-p.y);
      const ax=winding*(p.y-prior.y)/edgeA, ay=-winding*(p.x-prior.x)/edgeA;
      const bx=winding*(next.y-p.y)/edgeB, by=-winding*(next.x-p.x)/edgeB;
      // Expand across the edge normal to cover seams even in almost edge-on strips.
      const offset=Math.min(3,.68/Math.max(.06,1+ax*bx+ay*by));
      const x=p.x+(ax+bx)*offset, y=p.y+(ay+by)*offset;
      if (i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
    }
    ctx.closePath();
    ctx.clip();
    ctx.transform(a,b,c,d,e,f);
    ctx.drawImage(image,0,0);
    ctx.restore();
  }
}
