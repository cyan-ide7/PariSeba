import React, { type ComponentType } from 'react';
import SvgNative, {
  Circle as CircleNative,
  type CircleProps,
  Path as PathNative,
  type PathProps,
  Rect as RectNative,
  type RectProps,
  type SvgProps,
} from 'react-native-svg';
import { getIconElements, PARISEVA_ICONS, type ParisevaIconName } from '@pariseva/shared';

const Svg = SvgNative as unknown as ComponentType<SvgProps>;
const Path = PathNative as unknown as ComponentType<PathProps>;
const Circle = CircleNative as unknown as ComponentType<CircleProps>;
const Rect = RectNative as unknown as ComponentType<RectProps>;

export interface ParisevaIconProps {
  name: ParisevaIconName;
  size?: number;
  width?: number;
  height?: number;
  color?: string;
}

/** Renders a cohesive modern SVG icon from the shared Pariseva icon registry. */
export function ParisevaIcon({ name, size = 22, width, height, color }: ParisevaIconProps) {
  const def = PARISEVA_ICONS[name];
  const elements = getIconElements(name, color);

  return (
    <Svg width={width ?? size} height={height ?? size} viewBox={def.viewBox} fill="none">
      {elements.map((el, index) => {
        if (el.tag === 'path') {
          return (
            <Path
              key={index}
              d={el.d}
              fill={el.fill}
              fillOpacity={el.fillOpacity}
              stroke={el.stroke}
              strokeOpacity={el.strokeOpacity}
              strokeWidth={el.strokeWidth}
              strokeLinecap={el.strokeLinecap}
              strokeLinejoin={el.strokeLinejoin}
            />
          );
        }
        if (el.tag === 'circle') {
          return (
            <Circle
              key={index}
              cx={el.cx}
              cy={el.cy}
              r={el.r}
              fill={el.fill}
              fillOpacity={el.fillOpacity}
              stroke={el.stroke}
              strokeOpacity={el.strokeOpacity}
              strokeWidth={el.strokeWidth}
            />
          );
        }
        return (
          <Rect
            key={index}
            x={el.x ?? 0}
            y={el.y ?? 0}
            width={el.width}
            height={el.height}
            rx={el.rx}
            fill={el.fill}
            fillOpacity={el.fillOpacity}
            stroke={el.stroke}
            strokeWidth={el.strokeWidth}
          />
        );
      })}
    </Svg>
  );
}

export type { ParisevaIconName };
