// The inspector's sections for a selected node of a three.js scene. Read-only:
// what the node is, its size and placement, and each material with the palette
// token its name points at. When the color on screen is not the token's value
// (the story tints it while it runs), both are shown.
import React from "react";

import { t } from "../../shared/i18n";
import { formatDimensions, formatVector } from "../../shared/labels";
import type { SceneMaterialInfo, SceneTrace } from "../../shared/protocol";
import { WarnIcon } from "../icons";
import { useStore } from "../store";
import { DevLine, Meta, Row, RowIcon, RowLabel, RowState, RowValue, Section, SectionHead, Swatch, TokenPill, ValueText } from "../styles";

const STATIC = { cursor: "default" } as const;

function InfoRow({ label, title, children, id }: { label: string; title?: string; children: React.ReactNode; id: string }) {
  return (
    <Row editable={false} open={false} style={STATIC} title={title} data-code-layer-scene-row={id}>
      <RowIcon />
      <RowLabel>{label}</RowLabel>
      <RowValue>
        <ValueText style={{ maxWidth: "100%" }}>{children}</ValueText>
      </RowValue>
      <RowState />
    </Row>
  );
}

function materialTitle(material: SceneMaterialInfo): string {
  const lines = [t("scene.materialTitle", { name: material.name || "—", type: material.type })];
  const details = [
    material.roughness !== null ? t("scene.roughness", { value: material.roughness }) : null,
    material.metalness !== null ? t("scene.metalness", { value: material.metalness }) : null,
    material.opacity < 1 || material.transparent ? t("scene.opacity", { value: material.opacity }) : null,
    material.emissive ? t("scene.emissive", { value: material.emissive }) : null,
  ].filter(Boolean);
  if (details.length > 0) lines.push(details.join(" · "));
  if (material.usedBy.length > 0) lines.push(t("scene.usedBy", { names: material.usedBy.join(", ") }));
  return lines.join("\n");
}

function MaterialRows({ material, index, dev }: { material: SceneMaterialInfo; index: number; dev: boolean }) {
  const source = material.tokenValue ?? material.shown;
  const title = materialTitle(material);
  const missing = material.token !== null && material.tokenValue === null;
  return (
    <>
      <Row editable={false} open={false} style={STATIC} title={title} data-code-layer-material={index} data-token={material.token ?? ""} data-differs={material.differs ? "true" : "false"}>
        <RowIcon>{source ? <Swatch color={source} /> : null}</RowIcon>
        <RowLabel>{t("scene.color")}</RowLabel>
        <RowValue>
          {source ? <ValueText>{source}</ValueText> : null}
          <TokenPill tone={material.token && !missing ? "token" : "muted"} title={missing ? t("scene.tokenMissing", { token: material.token ?? "" }) : undefined}>
            {material.token ?? (material.name || t("scene.noToken"))}
          </TokenPill>
        </RowValue>
        <RowState tone={missing ? "warn" : "muted"}>{missing ? <WarnIcon /> : null}</RowState>
      </Row>
      {material.differs && material.shown ? (
        <Row editable={false} open={false} style={STATIC} title={t("scene.shownTitle", { shown: material.shown, value: material.tokenValue ?? "" })} data-code-layer-material-shown={index}>
          <RowIcon>
            <Swatch color={material.shown} />
          </RowIcon>
          <RowLabel>{t("scene.shown")}</RowLabel>
          <RowValue>
            <ValueText>{material.shown}</ValueText>
          </RowValue>
          <RowState tone="warn">
            <WarnIcon />
          </RowState>
        </Row>
      ) : null}
      {dev ? (
        <DevLine data-code-layer-material-source={index}>
          {material.name}
          {material.tokenFile ? ` · ${t("scene.source", { file: material.tokenFile, line: material.tokenLine ?? "?" })}` : ""}
        </DevLine>
      ) : null}
    </>
  );
}

export function SceneSections({ scene, dev }: { scene: SceneTrace; dev: boolean }) {
  // AI color edits of 3D objects are set up and ready: the note says how colors change instead of "read-only".
  const sceneAgent = useStore((st) => Boolean(st.agent.status?.ready && st.agent.status.kinds?.edit));
  // Only swaps (scene.swap without scene.write): colors stay read-only, objects can be swapped below.
  const swapOnly = useStore((st) => Boolean(st.agent.status?.kinds && !st.agent.status.kinds.edit && st.agent.status.kinds.swap));
  return (
    <>
      <Section data-code-layer-section="scene-object">
        <SectionHead>
          <span>{t("scene.section.object")}</span>
        </SectionHead>
        <InfoRow id="type" label={t("scene.type")}>
          {scene.type}
        </InfoRow>
        {scene.dimensions ? (
          <InfoRow id="size" label={t("scene.size")} title={t("scene.sizeTitle")}>
            {formatDimensions(scene.dimensions, scene.units)}
          </InfoRow>
        ) : null}
        <InfoRow id="geometry" label={t("scene.geometry")} title={t("scene.geometryTitle", { meshes: scene.meshes, triangles: scene.triangles.toLocaleString() })}>
          {t("scene.geometryValue", { meshes: scene.meshes, triangles: scene.triangles.toLocaleString() })}
        </InfoRow>
        <InfoRow id="position" label={t("scene.position")} title={t("scene.transformTitle")}>
          {formatVector(scene.position)}
        </InfoRow>
        <InfoRow id="rotation" label={t("scene.rotation")} title={t("scene.transformTitle")}>
          {scene.rotation.map((value) => `${value}°`).join(", ")}
        </InfoRow>
        <InfoRow id="scale" label={t("scene.scale")} title={t("scene.transformTitle")}>
          {formatVector(scene.scale)}
        </InfoRow>
      </Section>
      {scene.materials.length > 0 ? (
        <Section data-code-layer-section="scene-materials" data-rows={scene.materials.length}>
          <SectionHead>
            <span>{t("scene.section.materials")}</span>
            {scene.moreMaterials > 0 ? <span style={{ fontWeight: 400, opacity: 0.7 }}>{t("scene.more", { count: scene.moreMaterials })}</span> : null}
          </SectionHead>
          {scene.materials.map((material, i) => (
            <MaterialRows key={`${material.name}-${i}`} material={material} index={i} dev={dev} />
          ))}
        </Section>
      ) : null}
      <Meta data-code-layer-scene-note style={{ padding: "4px 12px 8px", whiteSpace: "normal" }}>
        {swapOnly ? t("scene.swapOnlyNote") : sceneAgent ? t("scene.agentNote") : t("scene.readOnly")}
        {dev ? <div>{t("scene.canvas", { width: scene.canvas.width, height: scene.canvas.height, camera: scene.canvas.camera })}</div> : null}
        {scene.problems.map((problem) => (
          <div key={problem}>{t("scene.problem", { problem })}</div>
        ))}
      </Meta>
    </>
  );
}
