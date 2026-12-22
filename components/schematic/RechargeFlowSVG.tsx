"use client";

import { motion, useReducedMotion } from "framer-motion";

export function RechargeFlowSVG() {
  const reducedMotion = useReducedMotion();

  return (
    <svg
      viewBox="0 0 820 110"
      className="w-full h-auto"
      role="img"
      aria-label="Catchment to structure to aquifer recharge flow schematic"
    >
      <defs>
        <linearGradient id="flow-grad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="50%" stopColor="#5EEAD4" />
          <stop offset="100%" stopColor="#A3E635" />
        </linearGradient>
      </defs>

      <line
        x1="70"
        y1="55"
        x2="750"
        y2="55"
        stroke="rgba(255,255,255,0.14)"
        strokeWidth="2"
      />
      <motion.line
        x1="70"
        y1="55"
        x2="750"
        y2="55"
        stroke="url(#flow-grad)"
        strokeWidth="2.5"
        strokeDasharray="10 10"
        animate={reducedMotion ? undefined : { strokeDashoffset: [40, 0] }}
        transition={{ repeat: Infinity, duration: 2.6, ease: "linear" }}
      />

      {[
        { x: 70, tag: "01", title: "CATCHMENT D8 + RAINFALL", color: "#38BDF8" },
        { x: 410, tag: "02", title: "DESILTED BASIN CAPTURE", color: "#5EEAD4" },
        { x: 750, tag: "03", title: "AQUIFER MRV VERIFIED", color: "#A3E635" },
      ].map((node) => (
        <g key={node.tag}>
          <circle cx={node.x} cy="55" r="14" fill="#04151B" stroke={node.color} strokeWidth="2" />
          <text
            x={node.x}
            y="59"
            textAnchor="middle"
            fill={node.color}
            fontSize="10"
            fontFamily="monospace"
            fontWeight="700"
          >
            {node.tag}
          </text>
          <text
            x={node.x}
            y="92"
            textAnchor="middle"
            fill="#CBD5E1"
            fontSize="10"
            fontFamily="monospace"
          >
            {node.title}
          </text>
        </g>
      ))}
    </svg>
  );
}
