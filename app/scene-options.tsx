import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { DEFAULT_SNOW, type Background, type SnowSettings, type SnowShape, type TreeForm } from "./scene/settings";

const places = [
  { label: "生活空间", choices: [["city", "冬日街区"], ["living", "壁炉客厅"], ["villas", "山麓别墅"]] },
  { label: "自然风景", choices: [["moon", "月下雪原"], ["aurora", "极光之夜"], ["sunset", "鎏金暮色"]] },
] as const;

const forms: ReadonlyArray<{ value: TreeForm; label: string; name: string }> = [
  { value: "fir", label: "实景树", name: "实景树" },
  { value: "particles", label: "星尘", name: "星尘粒子树" },
  { value: "aurora", label: "流光", name: "流光粒子树" },
  { value: "frost", label: "冰晶", name: "冰晶树" },
  { value: "lantern", label: "萤火", name: "萤火树" },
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
  onForm: (value: TreeForm) => void;
  onBackground: (value: Background) => void;
  onSnow: (value: SnowSettings) => void;
  onClearSnow: () => void;
};

function Picker({ id, label, name, summary, heading, children }: {
  id: string; label: string; name: string; summary: string; heading: string; children: ReactNode;
}) {
  return (
    <div className={`picker picker-${id}`}>
      <button type="button" className="picker-button" aria-label={name} aria-describedby={`${id}-summary`} popoverTarget={id}>
        <span className="picker-label">{label}</span>
        <span className="picker-value" id={`${id}-summary`}>{summary}<i className="caret" aria-hidden="true" /></span>
      </button>
      <section className="paper-panel" id={id} popover="auto" aria-labelledby={`${id}-heading`}>
        <header className="panel-header">
          <h2 id={`${id}-heading`}>{heading}</h2>
          <button type="button" className="panel-close" aria-label={`关闭${heading}`} popoverTarget={id} popoverTargetAction="hide">
            <i aria-hidden="true" />
          </button>
        </header>
        <div className="panel-body">{children}</div>
      </section>
    </div>
  );
}

export default function SceneOptions({ form, background, onForm, onBackground, onSnow, onClearSnow }: Props) {
  const [snow, setSnow] = useState<SnowSettings>(DEFAULT_SNOW);
  const [cleared, setCleared] = useState(false);
  const clearTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(clearTimer.current), []);

  function updateSnow(value: SnowSettings) {
    setSnow(value);
    onSnow(value);
  }

  const currentPlace = places.flatMap(group => [...group.choices]).find(([value]) => value === background)![1];
  const currentForm = forms.find(option => option.value === form)!.label;
  const currentShape = shapes.find(shape => shape.value === snow.shape)!.label;
  return (
    <div className="edit-controls" role="group" aria-label="场景编辑">
      <Picker id="place-menu" name="切换场景" label="场景" summary={currentPlace} heading="选择场景">
        <div className="place-list" role="radiogroup" aria-label="背景">
          {places.map(group => (
            <div className="place-column" key={group.label}>
              <h3>{group.label}</h3>
              {group.choices.map(([value, label]) =>
                <label className="menu-choice" key={value}>
                  <input type="radio" name="background" value={value} checked={value === background}
                    onChange={() => { setCleared(false); onBackground(value); }} />
                  <span>{label}</span>
                </label>
              )}
            </div>
          ))}
        </div>
      </Picker>
      <Picker id="tree-menu" name="树形效果" label="树形" summary={currentForm} heading="树形效果">
        <div className="tree-list" role="radiogroup" aria-label="树的形态">
          {forms.map(({ value, label, name }) =>
            <label className="menu-choice" key={value}>
              <input type="radio" value={value} name="tree-form" checked={form === value} aria-label={name} onChange={() => onForm(value)} />
              <span>{label}</span>
            </label>
          )}
        </div>
      </Picker>
      <Picker id="weather-menu" name="飘雪设置" label={background === "living" ? "窗外飘雪" : "飘雪"}
        summary={snow.density === 0 ? "无雪" : currentShape} heading={background === "living" ? "窗外飘雪" : "飘雪设置"}>
        <fieldset className="shape-field">
          <legend>雪花形状</legend>
          <div className="shape-list">
            {shapes.map(({ value, label }) =>
              <label className="shape-choice" key={value}>
                <input type="radio" name="snow-shape" value={value} checked={value === snow.shape}
                  onChange={() => updateSnow({ ...snow, shape: value })} />
                <span><i className={`flake-mark mark-${value}`} aria-hidden="true" />{label}</span>
              </label>
            )}
          </div>
        </fieldset>
        <div className="sliders">
          {sliders.map(({ key, label, min, max, step }) => {
            const value = snow[key];
            return (
              <div className="slider-row" key={key}>
                <label htmlFor={`snow-${key}`}>{label}</label>
                <input type="range" id={`snow-${key}`} min={min} max={max} step={step} value={value}
                  style={{ "--level": `${(value - min) / (max - min) * 100}%` } as CSSProperties}
                  aria-valuetext={key === "density" ? `${value}%` : `${value} 倍`}
                  onChange={event => updateSnow({ ...snow, [key]: event.currentTarget.valueAsNumber })} />
                <output htmlFor={`snow-${key}`} aria-hidden="true">{key === "density" ? `${value}%` : `${value.toFixed(1)}×`}</output>
              </div>
            );
          })}
        </div>
        <div className="snow-actions">
          <button type="button" aria-label="清除积雪" onClick={() => {
            onClearSnow();
            setCleared(true);
            clearTimeout(clearTimer.current);
            clearTimer.current = setTimeout(() => setCleared(false), 1500);
          }}><span role="status">{cleared ? "积雪已清除" : "清除积雪"}</span></button>
          <button type="button" aria-label="恢复默认飘雪" onClick={() => updateSnow(DEFAULT_SNOW)}>恢复默认</button>
        </div>
      </Picker>
    </div>
  );
}
