(() => {
  const year = document.querySelector("#year");
  if (year) year.textContent = new Date().getFullYear();

  const canvas = document.querySelector("#scene");
  if (!canvas) return;

  const context = canvas.getContext("2d");
  if (!context) return;

  const scrubber = document.querySelector("#time-scrubber");
  const scrubberWrap = document.querySelector(".scrubber-wrap");
  const timeReadout = document.querySelector("#time-readout");
  const playbackToggle = document.querySelector("#playback-toggle");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  let width = 0;
  let height = 0;
  let animationFrame = 0;
  let isVisible = true;
  let playing = !reducedMotion.matches;
  let scrubbing = false;
  let sceneTime = 3.74;
  let lastTimestamp = null;
  let orbitX = 0;
  let orbitY = 0;
  let targetOrbitX = 0;
  let targetOrbitY = 0;
  let seed = 41;

  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const gaussian = () => {
    const u = Math.max(random(), 0.0001);
    const v = random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };

  const points = Array.from({ length: 335 }, (_, index) => {
    const u = random() * Math.PI * 2;
    const v = random() * Math.PI * 2;
    const radius = 12 + Math.abs(gaussian()) * 22;
    return {
      u,
      v,
      radius,
      size: 0.5 + random() * 1.7,
      phase: random() * Math.PI * 2,
      core: index > 239,
      x: gaussian() * 48,
      y: gaussian() * 74,
      z: gaussian() * 48,
      color: index % 11 === 0 ? "255,107,61" : index % 5 === 0 ? "184,232,205" : "203,218,207",
    };
  });

  const updateTimeline = () => {
    const value = Math.round(sceneTime * 100);
    const progress = (sceneTime / 6) * 100;
    scrubber.value = String(value);
    scrubberWrap.style.setProperty("--progress", `${progress}%`);
    timeReadout.textContent = `T = ${sceneTime.toFixed(2).padStart(5, "0")}`;
  };

  const updatePlaybackButton = () => {
    playbackToggle.textContent = playing ? "PAUSE" : "PLAY";
    playbackToggle.setAttribute("aria-label", playing ? "Pause scene animation" : "Play scene animation");
  };

  const setPlaying = (value) => {
    playing = value;
    lastTimestamp = null;
    updatePlaybackButton();
  };

  const resize = () => {
    const bounds = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = bounds.width;
    height = bounds.height;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw();
  };

  const project = (x, y, z, yaw, pitch, scale) => {
    const cosYaw = Math.cos(yaw);
    const sinYaw = Math.sin(yaw);
    const cosPitch = Math.cos(pitch);
    const sinPitch = Math.sin(pitch);
    const rotatedX = x * cosYaw - z * sinYaw;
    const rotatedZ = x * sinYaw + z * cosYaw;
    const rotatedY = y * cosPitch - rotatedZ * sinPitch;
    const depth = y * sinPitch + rotatedZ * cosPitch;
    const perspective = 520 / (520 + depth);
    const mobile = width <= 680;
    const centerX = width * (mobile ? 0.5 : 0.66);
    const centerY = height * (mobile ? 0.42 : 0.46);

    return {
      x: centerX + rotatedX * scale * perspective,
      y: centerY + rotatedY * scale * perspective,
      depth,
      perspective,
    };
  };

  const ringPosition = (u, radius, v, time) => {
    const pulse = Math.sin(u * 3 + time * 1.2) * 7;
    const r = radius + pulse;
    return {
      x: (112 + r * Math.cos(v)) * Math.cos(u),
      y: r * Math.sin(v) + Math.sin(u * 2 + time * 0.55) * 8,
      z: (112 + r * Math.cos(v)) * Math.sin(u),
    };
  };

  const drawGuide = (yaw, pitch, scale, time, offset) => {
    context.beginPath();
    for (let step = 0; step <= 120; step += 1) {
      const u = (step / 120) * Math.PI * 2;
      const position = ringPosition(u, offset, Math.PI / 2, time);
      const point = project(position.x, position.y, position.z, yaw, pitch, scale);
      if (step === 0) context.moveTo(point.x, point.y);
      else context.lineTo(point.x, point.y);
    }
    context.closePath();
    context.stroke();
  };

  function draw() {
    if (!width || !height) return;

    context.clearRect(0, 0, width, height);
    const mobile = width <= 680;
    const yaw = -0.55 + sceneTime * 0.09 + orbitX;
    const pitch = 0.91 + Math.sin(sceneTime * 0.25) * 0.06 + orbitY;
    const scale = mobile
      ? Math.min(width / 350, height / 720) * 1.02
      : Math.min(width / 520, height / 540) * 1.3;

    context.save();
    context.lineWidth = 0.6;
    context.strokeStyle = "rgba(152,184,162,0.13)";
    drawGuide(yaw, pitch, scale, sceneTime, -8);
    drawGuide(yaw, pitch, scale, sceneTime, 8);
    context.strokeStyle = "rgba(152,184,162,0.06)";
    drawGuide(yaw, pitch, scale, sceneTime, 29);
    context.restore();

    const projected = points.map((point) => {
      let position;
      if (point.core) {
        position = {
          x: point.x + Math.sin(sceneTime * 0.5 + point.phase) * 7,
          y: point.y + Math.cos(sceneTime * 0.5 + point.phase) * 8,
          z: point.z,
        };
      } else {
        position = ringPosition(point.u, point.radius, point.v, sceneTime);
      }
      return { ...point, ...project(position.x, position.y, position.z, yaw, pitch, scale) };
    });

    projected.sort((a, b) => b.depth - a.depth);

    for (const point of projected) {
      const alpha = Math.max(0.16, Math.min(0.92, 0.7 - point.depth / 650));
      const radius = point.size * point.perspective * Math.max(0.8, scale);
      context.beginPath();
      context.arc(point.x, point.y, radius, 0, Math.PI * 2);
      context.fillStyle = `rgba(${point.color},${alpha})`;
      context.fill();

      if (point.size > 1.8) {
        context.beginPath();
        context.arc(point.x, point.y, radius * 4, 0, Math.PI * 2);
        context.fillStyle = `rgba(${point.color},${alpha * 0.055})`;
        context.fill();
      }
    }

    context.save();
    context.strokeStyle = "rgba(255,255,255,0.16)";
    context.lineWidth = 0.6;
    const originX = mobile ? width * 0.16 : width * 0.12;
    const originY = height * (mobile ? 0.57 : 0.72);
    const axisLength = Math.min(width, height) * 0.075;
    const axes = [[axisLength, axisLength * 0.2], [axisLength * 0.1, -axisLength], [-axisLength * 0.7, axisLength * 0.45]];
    for (const [x, y] of axes) {
      context.beginPath();
      context.moveTo(originX, originY);
      context.lineTo(originX + x, originY + y);
      context.stroke();
    }
    context.restore();
  }

  const animate = (timestamp) => {
    if (lastTimestamp === null) lastTimestamp = timestamp;
    const delta = Math.min((timestamp - lastTimestamp) / 1000, 0.05);
    lastTimestamp = timestamp;

    if (playing && !scrubbing) {
      sceneTime = (sceneTime + delta * 0.35) % 6;
      updateTimeline();
    }

    orbitX += (targetOrbitX - orbitX) * 0.06;
    orbitY += (targetOrbitY - orbitY) * 0.06;
    draw();

    if (isVisible && !document.hidden) animationFrame = requestAnimationFrame(animate);
  };

  const start = () => {
    cancelAnimationFrame(animationFrame);
    lastTimestamp = null;
    if (isVisible && !document.hidden) animationFrame = requestAnimationFrame(animate);
  };

  canvas.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    const bounds = canvas.getBoundingClientRect();
    targetOrbitX = ((event.clientX - bounds.left) / bounds.width - 0.5) * 1.1;
    targetOrbitY = ((event.clientY - bounds.top) / bounds.height - 0.5) * 0.35;
  });

  canvas.addEventListener("pointerleave", () => {
    targetOrbitX = 0;
    targetOrbitY = 0;
  });

  scrubber.addEventListener("pointerdown", () => {
    scrubbing = true;
    setPlaying(false);
  });

  window.addEventListener("pointerup", () => {
    scrubbing = false;
  });

  scrubber.addEventListener("input", () => {
    sceneTime = Number(scrubber.value) / 100;
    setPlaying(false);
    updateTimeline();
    draw();
  });

  playbackToggle.addEventListener("click", () => {
    setPlaying(!playing);
  });

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);

  const intersectionObserver = new IntersectionObserver(([entry]) => {
    isVisible = entry.isIntersecting;
    if (isVisible) start();
    else cancelAnimationFrame(animationFrame);
  });
  intersectionObserver.observe(canvas);

  document.addEventListener("visibilitychange", start);
  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) setPlaying(false);
  });

  updateTimeline();
  updatePlaybackButton();
  resize();
  start();
})();
