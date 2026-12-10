"use client";

import { useEffect, useRef, useState } from "react";
import {
  downloadWinterPostcard,
  POSTCARD_RATIOS,
  POSTCARD_TEMPLATES,
  renderWinterPostcard,
  type PostcardRatio,
  type PostcardTemplate,
} from "./postcard";

type Props = {
  open: boolean;
  sceneName: string;
  initialTitle: string;
  initialSubtitle: string;
  initialWish?: string;
  onCaptureFrame: () => HTMLCanvasElement | null;
  onTitleChange: (value: string) => void;
  onSubtitleChange: (value: string) => void;
  onClose: () => void;
};

export default function PostcardStudio({
  open,
  sceneName,
  initialTitle,
  initialSubtitle,
  initialWish = "",
  onCaptureFrame,
  onTitleChange,
  onSubtitleChange,
  onClose,
}: Props) {
  const previewRef = useRef<HTMLCanvasElement>(null);
  const snapshotRef = useRef<HTMLCanvasElement | null>(null);
  const [template, setTemplate] = useState<PostcardTemplate>("gold");
  const [ratio, setRatio] = useState<PostcardRatio>("landscape");
  const [toName, setToName] = useState("");
  const [fromName, setFromName] = useState("");
  const [wishText, setWishText] = useState(initialWish);
  const [saved, setSaved] = useState(false);
  const [captureTick, setCaptureTick] = useState(0);

  // Capture the WebGL frame once on mount (or on recapture) and re-render live preview directly without cascading setState.
  useEffect(() => {
    if (!open || !previewRef.current) return;
    if (!snapshotRef.current) {
      const frame = onCaptureFrame();
      if (frame && frame.width > 0 && frame.height > 0) {
        const copy = document.createElement("canvas");
        copy.width = frame.width;
        copy.height = frame.height;
        copy.getContext("2d")?.drawImage(frame, 0, 0);
        snapshotRef.current = copy;
      }
    }
    if (!snapshotRef.current) return;
    renderWinterPostcard(
      previewRef.current,
      snapshotRef.current,
      {
        template,
        ratio,
        title: initialTitle,
        subtitle: initialSubtitle,
        toName,
        fromName,
        sceneName,
        wishText,
      },
      0.45,
    );
  }, [open, captureTick, template, ratio, initialTitle, initialSubtitle, toName, fromName, sceneName, wishText, onCaptureFrame]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  function handleRecapture() {
    const frame = onCaptureFrame();
    if (!frame || !frame.width) return;
    const copy = document.createElement("canvas");
    copy.width = frame.width;
    copy.height = frame.height;
    copy.getContext("2d")?.drawImage(frame, 0, 0);
    snapshotRef.current = copy;
    setCaptureTick(t => t + 1);
  }

  function handleDownload() {
    if (!snapshotRef.current) return;
    const ok = downloadWinterPostcard(snapshotRef.current, {
      template,
      ratio,
      title: initialTitle,
      subtitle: initialSubtitle,
      toName,
      fromName,
      sceneName,
      wishText,
    });
    if (ok) {
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2000);
    }
  }

  return (
    <div className="studio-backdrop" role="dialog" aria-modal="true" aria-labelledby="studio-heading" onClick={onClose}>
      <div className="studio-modal" onClick={e => e.stopPropagation()}>
        <header className="studio-header">
          <div>
            <h2 id="studio-heading">圣诞明信片工坊</h2>
            <p>4 套定制画风 · 实时预览 · 高清 PNG 一键导出</p>
          </div>
          <button type="button" className="panel-close" aria-label="关闭明信片工坊" onClick={onClose}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </button>
        </header>

        <div className="studio-grid">
          <div className="studio-preview-pane">
            <div className={`studio-canvas-frame ratio-${ratio}`}>
              <canvas ref={previewRef} className="studio-preview-canvas" />
            </div>
            <button type="button" className="studio-recapture" onClick={handleRecapture}>
              ↻ 重新捕捉当前 3D 视角
            </button>
          </div>

          <div className="studio-controls">
            <div className="studio-group">
              <span className="field-label">选择明信片风格</span>
              <div className="studio-templates">
                {POSTCARD_TEMPLATES.map(item => (
                  <button
                    type="button"
                    key={item.id}
                    className={`studio-tpl-btn${template === item.id ? " is-active" : ""}`}
                    onClick={() => setTemplate(item.id)}
                  >
                    <strong>{item.label}</strong>
                    <small>{item.note}</small>
                  </button>
                ))}
              </div>
            </div>

            <div className="studio-group">
              <span className="field-label">画幅比例</span>
              <div className="studio-ratios">
                {POSTCARD_RATIOS.map(item => (
                  <button
                    type="button"
                    key={item.id}
                    className={`studio-ratio-btn${ratio === item.id ? " is-active" : ""}`}
                    onClick={() => setRatio(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="studio-group">
              <span className="field-label">祝福语与落款署名</span>
              <div className="studio-fields">
                <input
                  type="text"
                  maxLength={14}
                  placeholder="主标题（如：圣诞快乐）"
                  value={initialTitle}
                  onChange={e => onTitleChange(e.currentTarget.value)}
                />
                <input
                  type="text"
                  maxLength={28}
                  placeholder="副标题祝福语"
                  value={initialSubtitle}
                  onChange={e => onSubtitleChange(e.currentTarget.value)}
                />
                <input
                  type="text"
                  maxLength={32}
                  placeholder="附带心愿寄语（可选）"
                  value={wishText}
                  onChange={e => setWishText(e.currentTarget.value)}
                />
                <div className="studio-sig-row">
                  <input
                    type="text"
                    maxLength={12}
                    placeholder="收件人 To（可选）"
                    value={toName}
                    onChange={e => setToName(e.currentTarget.value)}
                  />
                  <input
                    type="text"
                    maxLength={12}
                    placeholder="署名 From（可选）"
                    value={fromName}
                    onChange={e => setFromName(e.currentTarget.value)}
                  />
                </div>
              </div>
            </div>

            <button
              type="button"
              className={`studio-download-btn${saved ? " is-done" : ""}`}
              onClick={handleDownload}
            >
              <svg className="icon" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 2.8v8.4m0 0-3.2-3.2M9 11.2l3.2-3.2M3 13.8h12" />
              </svg>
              <span>{saved ? "✓ 高清明信片已保存" : "导出高清明信片 PNG"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
