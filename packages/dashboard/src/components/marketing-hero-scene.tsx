"use client";

import { useEffect, useRef } from "react";
import { DESK_HERO_SCENE_CSS, DESK_HERO_SCENE_INNER_HTML } from "./desk-hero-scene-html";

export function MarketingHeroScene() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const shadow = host.shadowRoot ?? host.attachShadow({ mode: "open" });
    if (!shadow.childElementCount) {
      const scene = document.createElement("div");
      scene.className = "scene";
      scene.id = "scene";
      scene.innerHTML = `<style>${DESK_HERO_SCENE_CSS}</style><div class="scene-inner">${DESK_HERO_SCENE_INNER_HTML}</div>`;
      shadow.appendChild(scene);
    }

    const scene = shadow.querySelector(".scene");
    const inner = shadow.querySelector(".scene-inner") as HTMLElement | null;
    if (!scene || !inner) return;

    const onMove = (e: Event) => {
      const pe = e as PointerEvent;
      const el = scene as HTMLElement;
      const r = el.getBoundingClientRect();
      const x = (pe.clientX - r.left) / r.width - 0.5;
      const y = (pe.clientY - r.top) / r.height - 0.5;
      inner.style.setProperty("--mx", `${x * 17}deg`);
      inner.style.setProperty("--my", `${-y * 13}deg`);
    };

    const onLeave = () => {
      inner.style.setProperty("--mx", "0deg");
      inner.style.setProperty("--my", "0deg");
    };

    scene.addEventListener("pointermove", onMove);
    scene.addEventListener("pointerleave", onLeave);

    return () => {
      scene.removeEventListener("pointermove", onMove);
      scene.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return <div ref={hostRef} className="desk-hero-scene-host" aria-hidden={false} />;
}