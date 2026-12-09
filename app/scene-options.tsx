import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  DEFAULT_MAGIC,
  DEFAULT_SNOW,
  type Background,
  type LightPalette,
  type LightPattern,
  type MagicSettings,
  type SnowSettings,
  type SnowShape,
  type TreeForm,
} from "./scene/settings";

const places = [
  {
    label: "生活空间",
    choices: [
      { value: "city", label: "冬日街区", note: "欧风暖灯广场" },
      { value: "living", label: "壁炉客厅", note: "炉火书房夜色" },
      { value: "villas", label: "山麓别墅", note: "雪岭木屋炊烟" },
    ],
  },
  {
    label: "自然风景",
    choices: [
      { value: "moon", label: "月下雪原", note: "弯月星野林间" },
      { value: "aurora", label: "极光之夜", note: "极地光幕漫舞" },
      { value: "sunset", label: "鎏金暮色", note: "粉金晚霞雪峰" },
    ],
  },
] as const;

const forms: ReadonlyArray<{ value: TreeForm; label: string; name: string; note: string }> = [
  { value: "fir", label: "实景树", name: "实景树", note: "冷杉与丝绒礼盒" },
  { value: "particles", label: "星尘", name: "星尘粒子树", note: "金翠微光汇聚" },
  { value: "aurora", label: "流光", name: "流光粒子树", note: "极光丝带缠绕" },
  { value: "frost", label: "冰晶", name: "冰晶树", note: "六棱折射冰雕" },
  { value: "lantern", label: "萤火", name: "萤火树", note: "暖琥珀拖尾" },
];

const palettes: ReadonlyArray<{ value: LightPalette; label: string }> = [
  { value: "warm", label: "暖金" },
  { value: "frost", label: "星河" },
  { value: "festive", label: "彩灯" },
];

const patterns: ReadonlyArray<{ value: LightPattern; label: string }> = [
  { value: "twinkle", label: "柔息" },
  { value: "cascade", label: "流光" },
  { value: "sparkle", label: "星闪" },
  { value: "pulse", label: "脉冲" },
];

const shapes: ReadonlyArray<{ value: SnowShape; label: string }> = [
  { value: "powder", label: "细雪" },
  { value: "crystal", label: "六角冰晶" },
  { value: "feather", label: "鹅毛雪" },
];

const sliders = [
  { key: "density", label: "雪量", min: 0, max: 100, step: 1 },
  { key: "speed", label: "下落速度", min: 0, max: 2, step: .1 },
  { key: "size", label: "雪花大小", min: .5, max: 2, step: .1 },
] as const;

type Props = {
  form: TreeForm;
  background: Background;
  palette: LightPalette;
  pattern: LightPattern;
  switchingBackground: boolean;
  onForm: (value: TreeForm) => void;
  onBackground: (value: Background) => void;
  onPalette: (value: LightPalette) => void;
  onPattern: (value: LightPattern) => void;
  onMagic: (value: MagicSettings) => void;
  onLaunchFirework: () => void;
  onSnow: (value: SnowSettings) => void;
  onClearSnow: () => void;
};

function FlakeIcon({ shape }: { shape: SnowShape }) {
  if (shape === "powder") {
    return (
      <svg className="flake-svg" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <circle cx="4.5" cy="4.2" r="1.35" />
        <circle cx="11.5" cy="5.6" r="1.1" opacity=".8" />
        <circle cx="7.4" cy="9.4" r="1.5" />
        <circle cx="11.8" cy="11.9" r=".95" opacity=".65" />
        <circle cx="3.8" cy="12.2" r="1.05" opacity=".75" />
      </svg>
    );
  }
  if (shape === "crystal") {
    return (
      <svg className="flake-svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" aria-hidden="true">
        <path d="M8 1.5v13M2.37 4.75l11.26 6.5M13.63 4.75l-11.26 6.5" />
        <path d="M6.4 3.1L8 4.6l1.6-1.5M6.4 12.9L8 11.4l1.6 1.5M3.1 6.7l2-.6-.6-2M12.9 9.3l-2 .6.6 2M12.9 6.7l-2-.6.6-2M3.1 9.3l2 .6-.6 2" strokeWidth="1" />
      </svg>
    );
  }
  return (
    <svg className="flake-svg" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M6.3 5.2c1.2-1.7 3.6-1.9 4.9-.5 1.1 1.1.9 3.1-.4 4.1.2 1.4-.9 2.7-2.4 2.7-1.1 0-2-.5-2.5-1.3-1.5.2-2.7-1-2.6-2.5.1-1.3 1.2-2.4 3-2.5Z" opacity=".92" />
      <circle cx="11.8" cy="11.4" r="1.05" opacity=".55" />
      <circle cx="4.2" cy="4.1" r=".85" opacity=".45" />
    </svg>
  );
}

function Picker({ id, name, summary, heading, leading, activeDot, busy, children }: {
  id: string;
  name: string;
  summary: string;
  heading: string;
  leading: ReactNode;
  activeDot?: boolean;
  busy?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`picker picker-${id}`}>
      <button
        type="button"
        className="pill-trigger"
        aria-label={name}
        aria-describedby={`${id}-summary`}
        popoverTarget={id}
        style={{ anchorName: `--anchor-${id}` } as CSSProperties}
      >
        <span className="pill-leading" aria-hidden="true">{leading}</span>
        <span className="pill-text" id={`${id}-summary`}>{summary}</span>
        {busy && <i className="busy-dot" aria-hidden="true" />}
        {!busy && activeDot && <i className="active-dot" aria-hidden="true" />}
        <svg className="caret" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3.2 4.6 6 7.4 8.8 4.6" />
        </svg>
      </button>
      <section
        className={`paper-panel panel-${id}`}
        id={id}
        popover="auto"
        aria-labelledby={`${id}-heading`}
        style={{ positionAnchor: `--anchor-${id}` } as CSSProperties}
      >
        <header className="panel-header">
          <h2 id={`${id}-heading`}>{heading}</h2>
          <button
            type="button"
            className="panel-close"
            aria-label={`关闭${heading}`}
            popoverTarget={id}
            popoverTargetAction="hide"
          >
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </button>
        </header>
        <div className="panel-body">{children}</div>
      </section>
    </div>
  );
}

export default function SceneOptions({
  form,
  background,
  palette,
  pattern,
  switchingBackground,
  onForm,
  onBackground,
  onPalette,
  onPattern,
  onMagic,
  onLaunchFirework,
  onSnow,
  onClearSnow,
}: Props) {
  const [snow, setSnow] = useState<SnowSettings>(DEFAULT_SNOW);
  const [magic, setMagic] = useState<MagicSettings>(DEFAULT_MAGIC);
  const [cleared, setCleared] = useState(false);
  const clearTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(clearTimer.current), []);

  function updateSnow(value: SnowSettings) {
    setSnow(value);
    onSnow(value);
  }

  function updateMagic(value: MagicSettings) {
    setMagic(value);
    onMagic(value);
  }

  const currentPlace = places.flatMap(group => [...group.choices]).find(choice => choice.value === background)!.label;
  const currentForm = forms.find(option => option.value === form)!.label;
  const currentShape = shapes.find(shape => shape.value === snow.shape)!.label;
  const magicActive = magic.fireworksShow || magic.meteorShower;

  return (
    <div className="edit-controls" role="group" aria-label="场景编辑">
      <Picker
        id="place-menu"
        name="切换场景"
        summary={currentPlace}
        heading="选择场景"
        busy={switchingBackground}
        leading={<i className={`mini-orb swatch-bg-${background}`} />}
      >
        <div className="place-list" role="radiogroup" aria-label="背景">
          {places.map(group => (
            <div className="place-column" key={group.label}>
              <h3>{group.label}</h3>
              {group.choices.map(({ value, label, note }) => (
                <label className="menu-choice" key={value}>
                  <input
                    type="radio"
                    name="background"
                    value={value}
                    checked={value === background}
                    onChange={() => {
                      setCleared(false);
                      onBackground(value);
                    }}
                  />
                  <span>
                    <i className={`swatch swatch-bg-${value}`} aria-hidden="true" />
                    <span className="choice-copy">
                      <strong>{label}</strong>
                      <small>{note}</small>
                    </span>
                    <svg className="check-mark" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M2.6 7.4 5.5 10.2 11.4 4" />
                    </svg>
                  </span>
                </label>
              ))}
            </div>
          ))}
        </div>
      </Picker>

      <Picker
        id="tree-menu"
        name="树形与灯光"
        summary={currentForm}
        heading="树形与灯效"
        leading={<i className={`mini-orb swatch-form-${form}`} />}
      >
        <div className="tree-list" role="radiogroup" aria-label="树的形态">
          {forms.map(({ value, label, name, note }) => (
            <label className="menu-choice" key={value}>
              <input
                type="radio"
                value={value}
                name="tree-form"
                checked={form === value}
                aria-label={name}
                onChange={() => onForm(value)}
              />
              <span>
                <i className={`swatch swatch-form-${value}`} aria-hidden="true" />
                <span className="choice-copy">
                  <strong>{label}</strong>
                  <small>{note}</small>
                </span>
                <svg className="check-mark" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M2.6 7.4 5.5 10.2 11.4 4" />
                </svg>
              </span>
            </label>
          ))}
        </div>

        <fieldset className="palette-field">
          <legend>灯串色调</legend>
          <div className="palette-list" role="radiogroup" aria-label="灯串色调">
            {palettes.map(({ value, label }) => (
              <label className="palette-choice" key={value}>
                <input
                  type="radio"
                  name="light-palette"
                  value={value}
                  checked={palette === value}
                  onChange={() => onPalette(value)}
                />
                <span>
                  <i className={`palette-dot dot-${value}`} aria-hidden="true" />
                  {label}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="pattern-field">
          <legend>灯效律动</legend>
          <div className="pattern-list" role="radiogroup" aria-label="灯效律动">
            {patterns.map(({ value, label }) => (
              <label className="palette-choice" key={value}>
                <input
                  type="radio"
                  name="light-pattern"
                  value={value}
                  checked={pattern === value}
                  onChange={() => onPattern(value)}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </Picker>

      <Picker
        id="weather-menu"
        name="飘雪设置"
        summary={snow.density === 0 ? "无雪" : currentShape}
        heading={background === "living" ? "窗外飘雪" : "飘雪设置"}
        leading={<FlakeIcon shape={snow.shape} />}
      >
        <fieldset className="shape-field">
          <legend>雪花形状</legend>
          <div className="shape-list">
            {shapes.map(({ value, label }) => (
              <label className="shape-choice" key={value}>
                <input
                  type="radio"
                  name="snow-shape"
                  value={value}
                  checked={value === snow.shape}
                  onChange={() => updateSnow({ ...snow, shape: value })}
                />
                <span>
                  <FlakeIcon shape={value} />
                  {label}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="sliders">
          {sliders.map(({ key, label, min, max, step }) => {
            const value = snow[key];
            return (
              <div className="slider-row" key={key}>
                <label htmlFor={`snow-${key}`}>{label}</label>
                <input
                  type="range"
                  id={`snow-${key}`}
                  min={min}
                  max={max}
                  step={step}
                  value={value}
                  style={{ "--level": `${((value - min) / (max - min)) * 100}%` } as CSSProperties}
                  aria-valuetext={key === "density" ? `${value}%` : `${value} 倍`}
                  onChange={event => updateSnow({ ...snow, [key]: event.currentTarget.valueAsNumber })}
                />
                <output htmlFor={`snow-${key}`} aria-hidden="true">
                  {key === "density" ? `${value}%` : `${value.toFixed(1)}×`}
                </output>
              </div>
            );
          })}
        </div>
        <div className="snow-actions">
          <button
            type="button"
            className={cleared ? "is-done" : undefined}
            aria-label="清除积雪"
            onClick={() => {
              onClearSnow();
              setCleared(true);
              clearTimeout(clearTimer.current);
              clearTimer.current = setTimeout(() => setCleared(false), 1600);
            }}
          >
            <span role="status">{cleared ? "✓ 积雪已清除" : "清除积雪"}</span>
          </button>
          <button type="button" aria-label="恢复默认飘雪" onClick={() => updateSnow(DEFAULT_SNOW)}>
            恢复默认
          </button>
        </div>
      </Picker>

      <Picker
        id="magic-menu"
        name="奇观特效"
        summary="奇观"
        heading="冬夜奇观特效"
        activeDot={magicActive}
        leading={(
          <svg className="flake-svg" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M8 1.2 9.4 6.6 14.8 8 9.4 9.4 8 14.8 6.6 9.4 1.2 8 6.6 6.6 8 1.2Z" />
          </svg>
        )}
      >
        <div className="magic-toggles">
          <button
            type="button"
            role="switch"
            aria-checked={magic.ribbon}
            className="toggle-row"
            onClick={() => updateMagic({ ...magic, ribbon: !magic.ribbon })}
          >
            <span className="toggle-copy">
              <strong>星河螺旋丝带</strong>
              <small>双股流光丝绸环绕圣诞树升腾</small>
            </span>
            <span className="switch-track" aria-hidden="true"><i /></span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={magic.fireworksShow}
            className="toggle-row"
            onClick={() => updateMagic({ ...magic, fireworksShow: !magic.fireworksShow })}
          >
            <span className="toggle-copy">
              <strong>连续烟花秀</strong>
              <small>高空持续绽放金色垂柳与星环烟花</small>
            </span>
            <span className="switch-track" aria-hidden="true"><i /></span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={magic.meteorShower}
            className="toggle-row"
            onClick={() => updateMagic({ ...magic, meteorShower: !magic.meteorShower })}
          >
            <span className="toggle-copy">
              <strong>极夜流星雨</strong>
              <small>多道发光流星划破冬夜天际</small>
            </span>
            <span className="switch-track" aria-hidden="true"><i /></span>
          </button>
        </div>

        <div className="sliders magic-sliders">
          <div className="slider-row">
            <label htmlFor="magic-aura">空气辉光</label>
            <input
              type="range"
              id="magic-aura"
              min={0}
              max={1}
              step={0.05}
              value={magic.aura}
              style={{ "--level": `${magic.aura * 100}%` } as CSSProperties}
              aria-valuetext={`${Math.round(magic.aura * 100)}%`}
              onChange={event => updateMagic({ ...magic, aura: event.currentTarget.valueAsNumber })}
            />
            <output htmlFor="magic-aura" aria-hidden="true">{Math.round(magic.aura * 100)}%</output>
          </div>
        </div>

        <div className="magic-footer">
          <button type="button" className="magic-cta" onClick={onLaunchFirework}>
            <svg className="icon" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
              <path d="M9 2.2v3M9 12.8v3M2.2 9h3M12.8 9h3M4.2 4.2l2.1 2.1M11.7 11.7l2.1 2.1M13.8 4.2l-2.1 2.1M6.3 11.7l-2.1 2.1" />
              <circle cx="9" cy="9" r="1.4" fill="currentColor" stroke="none" />
            </svg>
            <span>立即绽放礼花</span>
          </button>
          <button type="button" className="magic-reset" onClick={() => updateMagic(DEFAULT_MAGIC)}>
            恢复默认
          </button>
        </div>
      </Picker>
    </div>
  );
}
