(() => {
  const year = document.querySelector("#year");
  if (year) year.textContent = new Date().getFullYear();

  const canvas = document.querySelector("#scene");
  if (!canvas) return;

  const context = canvas.getContext("2d");
  if (!context) return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let width = 0;
  let height = 0;
  let animationFrame = 0;
  let isVisible = true;

  let seed = 29;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const gaussian = () => {
    const u = Math.max(random(), 0.0001);
    const v = random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };

  const ringPoints = Array.from({ length: 240 }, (_, index) => {
    const u = random() * Math.PI * 2;
    const v = random() * Math.PI * 2;
    const radius = 18 + Math.abs(gaussian()) * 15;
    return {
      family: "ring",
      u,
      v,
      radius,
      size: 0.65 + random() * 1.65,
      phase: random() * Math.PI * 2,
      color: index % 9 === 0 ? "232, 112, 70" : index % 4 === 0 ? "185, 216, 196" : "213, 228, 216",
    };
  });

  const corePoints = Array.from({ length: 95 }, (_, index) => ({
    family: "core",
    x: gaussian() * 39,
    y: gaussian() * 58,
    z: gaussian() * 39,
    size: 0.55 + random() * 1.45,
    phase: random() * Math.PI * 2,
    color: index % 7 === 0 ? "232, 112, 70" : "146, 183, 159",
  }));

  const points = [...ringPoints, ...corePoints];

  const resize = () => {
    const bounds = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = bounds.width;
    height = bounds.height;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (reducedMotion.matches) draw(0);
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
    const perspective = 430 / (430 + depth);

    return {
      x: width * 0.5 + rotatedX * scale * perspective,
      y: height * 0.43 + rotatedY * scale * perspective,
      depth,
      perspective,
    };
  };

  const ringPosition = (u, radius, v, time) => {
    const pulse = Math.sin(u * 3 + time * 1.8) * 5;
    const r = radius + pulse;
    return {
      x: (94 + r * Math.cos(v)) * Math.cos(u),
      y: r * Math.sin(v) + Math.sin(u * 2 + time) * 8,
      z: (94 + r * Math.cos(v)) * Math.sin(u),
    };
  };

  const drawGuide = (yaw, pitch, scale, time, offset = 0) => {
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

  function draw(timestamp = 0) {
    context.clearRect(0, 0, width, height);
    const time = timestamp * 0.00045;
    const yaw = -0.42 + time * 0.32;
    const pitch = 0.92 + Math.sin(time * 0.35) * 0.07;
    const scale = Math.min(width / 360, height / 430) * 1.12;

    context.save();
    context.lineWidth = 0.55;
    context.strokeStyle = "rgba(185, 216, 196, 0.15)";
    drawGuide(yaw, pitch, scale, time, -8);
    drawGuide(yaw, pitch, scale, time, 8);
    context.strokeStyle = "rgba(185, 216, 196, 0.07)";
    drawGuide(yaw, pitch, scale, time, 29);
    context.restore();

    const projected = points.map((point) => {
      let position;
      if (point.family === "ring") {
        position = ringPosition(point.u, point.radius, point.v, time);
      } else {
        position = {
          x: point.x + Math.sin(time + point.phase) * 5,
          y: point.y + Math.cos(time * 1.2 + point.phase) * 7,
          z: point.z + Math.sin(time * 0.8 + point.phase) * 4,
        };
      }
      return { ...point, ...project(position.x, position.y, position.z, yaw, pitch, scale) };
    });

    projected.sort((a, b) => b.depth - a.depth);

    for (const point of projected) {
      const alpha = Math.max(0.2, Math.min(0.95, 0.72 - point.depth / 500));
      const radius = point.size * point.perspective * Math.max(0.8, scale);
      context.beginPath();
      context.arc(point.x, point.y, radius, 0, Math.PI * 2);
      context.fillStyle = `rgba(${point.color}, ${alpha})`;
      context.fill();

      if (point.size > 1.9) {
        context.beginPath();
        context.arc(point.x, point.y, radius * 3.3, 0, Math.PI * 2);
        context.fillStyle = `rgba(${point.color}, ${alpha * 0.07})`;
        context.fill();
      }
    }

    context.save();
    context.strokeStyle = "rgba(255, 255, 255, 0.16)";
    context.lineWidth = 0.6;
    const originX = width * 0.16;
    const originY = height * 0.7;
    const axisLength = Math.min(width, height) * 0.1;
    const axes = [
      [axisLength, axisLength * 0.2],
      [axisLength * 0.1, -axisLength],
      [-axisLength * 0.7, axisLength * 0.45],
    ];
    for (const [x, y] of axes) {
      context.beginPath();
      context.moveTo(originX, originY);
      context.lineTo(originX + x, originY + y);
      context.stroke();
    }
    context.restore();
  }

  const animate = (timestamp) => {
    draw(timestamp);
    if (isVisible && !document.hidden && !reducedMotion.matches) {
      animationFrame = requestAnimationFrame(animate);
    }
  };

  const start = () => {
    cancelAnimationFrame(animationFrame);
    if (reducedMotion.matches) draw(0);
    else animationFrame = requestAnimationFrame(animate);
  };

  const resizeObserver = new ResizeObserver(() => {
    resize();
    if (reducedMotion.matches) draw(0);
  });
  resizeObserver.observe(canvas);

  const intersectionObserver = new IntersectionObserver(([entry]) => {
    isVisible = entry.isIntersecting;
    if (isVisible) start();
    else cancelAnimationFrame(animationFrame);
  });
  intersectionObserver.observe(canvas);

  document.addEventListener("visibilitychange", start);
  reducedMotion.addEventListener("change", start);
  resize();
  start();
})();
