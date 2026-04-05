import { useEffect, useRef } from "react";
import * as PIXI from "pixi.js";

function shortId(id) {
  return id.slice(0, 4);
}

function colorToHex(color, fallback = 0x9ad1d4) {
  if (typeof color !== "string" || !/^#[0-9A-Fa-f]{6}$/.test(color)) {
    return fallback;
  }

  return Number.parseInt(color.slice(1), 16);
}

export default function PixiWorld({ users, myId, width, height, radius, debugMode }) {
  const wrapperRef = useRef(null);
  const appRef = useRef(null);
  const nodesRef = useRef(new Map());

  useEffect(() => {
    const app = new PIXI.Application({
      width,
      height,
      backgroundColor: 0x07131f,
      antialias: true
    });

    const wrapper = wrapperRef.current;
    if (!wrapper) {
      return undefined;
    }

    wrapper.appendChild(app.view);

    // Decorative star and grid layer to make the map easier to navigate.
    const background = new PIXI.Graphics();
    background.beginFill(0x07131f);
    background.drawRect(0, 0, width, height);
    background.endFill();

    background.lineStyle(1, 0x16324f, 0.35);
    for (let x = 0; x <= width; x += 60) {
      background.moveTo(x, 0);
      background.lineTo(x, height);
    }
    for (let y = 0; y <= height; y += 60) {
      background.moveTo(0, y);
      background.lineTo(width, y);
    }

    for (let i = 0; i < 120; i += 1) {
      const starX = Math.random() * width;
      const starY = Math.random() * height;
      const size = Math.random() * 1.8 + 0.4;
      background.beginFill(0x9ad1d4, 0.5);
      background.drawCircle(starX, starY, size);
      background.endFill();
    }

    const worldLayer = new PIXI.Container();
    const rangeLayer = new PIXI.Graphics();
    const debugLayer = new PIXI.Graphics();

    app.stage.addChild(background);
    app.stage.addChild(rangeLayer);
    app.stage.addChild(debugLayer);
    app.stage.addChild(worldLayer);

    app.ticker.add(() => {
      nodesRef.current.forEach((node) => {
        node.container.x += (node.targetX - node.container.x) * 0.22;
        node.container.y += (node.targetY - node.container.y) * 0.22;
      });
    });

    appRef.current = { app, worldLayer, rangeLayer, debugLayer };

    return () => {
      nodesRef.current.clear();
      appRef.current = null;
      app.destroy(true, true);
    };
  }, [height, width]);

  useEffect(() => {
    const refs = appRef.current;
    if (!refs) {
      return;
    }

    const { worldLayer, rangeLayer, debugLayer } = refs;
    const idsInPayload = new Set(users.map((user) => user.socketId));
    const myUser = users.find((user) => user.socketId === myId);
    const nearbySet = new Set(myUser?.nearbyUsers || []);

    users.forEach((user) => {
      let node = nodesRef.current.get(user.socketId);

      if (!node) {
        const container = new PIXI.Container();
        const circle = new PIXI.Graphics();
        const label = new PIXI.Text(shortId(user.socketId), {
          fill: 0xeaf4f4,
          fontFamily: "Space Grotesk",
          fontSize: 11,
          fontWeight: "700"
        });

        label.anchor.set(0.5, 1.4);

        container.addChild(circle);
        container.addChild(label);
        worldLayer.addChild(container);

        node = {
          container,
          circle,
          label,
          targetX: user.x,
          targetY: user.y
        };

        nodesRef.current.set(user.socketId, node);
      }

      const isSelf = user.socketId === myId;
      const isNearby = nearbySet.has(user.socketId);
      const baseColor = colorToHex(user.color, 0x9ad1d4);
      const color = isSelf ? 0xff9f1c : isNearby ? baseColor : baseColor;

      node.targetX = user.x;
      node.targetY = user.y;
      node.label.text = debugMode
        ? `${user.name || shortId(user.socketId)}\n(${user.x.toFixed(0)}, ${user.y.toFixed(0)})`
        : user.name || shortId(user.socketId);
      node.circle.clear();

      node.circle.lineStyle(isSelf ? 3 : 2, 0xffffff, isSelf ? 0.75 : 0.45);
      node.circle.beginFill(color, 0.95);
      node.circle.drawCircle(0, 0, isSelf ? 16 : 14);
      node.circle.endFill();
    });

    nodesRef.current.forEach((node, id) => {
      if (!idsInPayload.has(id)) {
        worldLayer.removeChild(node.container);
        node.container.destroy({ children: true });
        nodesRef.current.delete(id);
      }
    });

    rangeLayer.clear();
    debugLayer.clear();

    if (myUser) {
      rangeLayer.lineStyle(2, 0x2a9d8f, 0.55);
      rangeLayer.beginFill(0x2a9d8f, 0.08);
      rangeLayer.drawCircle(myUser.x, myUser.y, radius);
      rangeLayer.endFill();

      if (debugMode) {
        debugLayer.lineStyle(1.5, 0x9ad1d4, 0.65);
        users.forEach((user) => {
          if (user.socketId === myId) {
            return;
          }

          debugLayer.moveTo(myUser.x, myUser.y);
          debugLayer.lineTo(user.x, user.y);
        });
      }
    }
  }, [debugMode, myId, radius, users]);

  return (
    <div className="h-full w-full overflow-auto rounded-2xl border border-cosmos-300/20">
      <div ref={wrapperRef} className="min-w-[1200px] min-h-[800px]" />
    </div>
  );
}
