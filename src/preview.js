'use strict';

const DiagramPreview = (() => {
  function bounds(points) {
    if (!points.length) return { x: 0, y: 0, w: 100, h: 60 };
    let x = points[0].x, y = points[0].y, right = x, bottom = y;
    for (const p of points) {
      x = Math.min(x, p.x); y = Math.min(y, p.y);
      right = Math.max(right, p.x); bottom = Math.max(bottom, p.y);
    }
    return { x, y, w: Math.max(18, right - x), h: Math.max(18, bottom - y) };
  }

  const corners = box => [{ x: box.x, y: box.y }, { x: box.x + box.w, y: box.y + box.h }];

  function draw(canvas, model, issue, centerOnIssue, zoom) {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const dpi = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpi);
    canvas.height = Math.round(height * dpi);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpi, dpi);
    ctx.fillStyle = '#172a3b';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#405266';
    for (let x = 13; x < width; x += 19) {
      for (let y = 13; y < height; y += 19) ctx.fillRect(x, y, 1, 1);
    }
    const edges = model.edges;
    const boxes = model.boxes;
    const targeted = centerOnIssue && issue;
    let area = bounds([...boxes.flatMap(corners), ...edges.flatMap(edge => edge.preview)]);
    if (targeted?.kind === 'overlap') area = bounds([...corners(issue.first), ...corners(issue.second)]);
    else if (targeted?.kind === 'crossing') area = bounds(corners(issue.second));
    else if (targeted?.kind === 'endpoint' && issue.first.preview.length) area = bounds(issue.first.preview);
    const factor = Math.min((width - 44) / (area.w + 10), (height - 44) / (area.h + 10), 3) * 1.45 ** zoom;
    const originX = width / 2 - (area.x + area.w / 2) * factor;
    const originY = height / 2 - (area.y + area.h / 2) * factor;
    const position = point => [originX + factor * point.x, originY + factor * point.y];
    const traced = new Set(issue ? [issue.first.id, issue.second?.id] : []);
    function route(points, color, weight, dashed) {
      if (points.length < 2) return;
      ctx.beginPath();
      points.forEach((p, i) => i ? ctx.lineTo(...position(p)) : ctx.moveTo(...position(p)));
      ctx.strokeStyle = color;
      ctx.lineWidth = weight;
      ctx.setLineDash(dashed ? [6, 5] : []);
      ctx.stroke();
    }
    for (const edge of edges) route(edge.preview, '#819ab6', 1.35, true);
    ctx.setLineDash([]);
    for (const box of boxes) {
      const [x, y] = position(box);
      const w = box.w * factor, h = box.h * factor;
      ctx.fillStyle = traced.has(box.id) ? '#354559' : '#21374e';
      ctx.fillRect(x, y, w, h);
      ctx.lineWidth = traced.has(box.id) ? 2 : 1;
      ctx.strokeStyle = traced.has(box.id) ? '#ffbf68' : '#7693ac';
      ctx.strokeRect(x, y, w, h);
    }
    if (issue?.kind === 'overlap') {
      const [x, y] = position(issue.rect);
      ctx.fillStyle = 'rgba(255,176,76,.36)';
      ctx.fillRect(x, y, issue.rect.w * factor, issue.rect.h * factor);
    }
    if (issue?.kind === 'crossing') route(issue.segment, '#ffd185', 2.8, false);
    if (issue?.kind === 'endpoint') {
      route(issue.first.preview, '#ffd185', 2.4, true);
      if (issue.first.preview.length === 1) {
        ctx.beginPath();
        ctx.arc(...position(issue.first.preview[0]), 6, 0, Math.PI * 2);
        ctx.fillStyle = '#ffd185';
        ctx.fill();
      }
    }
    ctx.setLineDash([]);
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    for (const box of boxes) {
      const [x, y] = position(box);
      const w = box.w * factor, h = box.h * factor;
      if (w < 19 || h < 14) continue;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.fillStyle = '#f0f5ff';
      ctx.fillText(box.label, x + 7, y + Math.min(16, h / 2));
      ctx.restore();
    }
  }
  return Object.freeze({ draw });
})();
