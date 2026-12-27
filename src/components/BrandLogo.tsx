import React from "react";

interface BrandLogoProps {
  variant?: "full" | "icon";
  surface?: "light" | "dark";
  className?: string;
}

export default function BrandLogo({
  variant = "full",
  surface = "light",
  className = "",
}: BrandLogoProps) {
  const wordmarkColor = surface === "dark" ? "#FFF5E8" : "#382317";
  const ringColor = "#382317";

  if (variant === "icon") {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 110 110"
        className={`shrink-0 ${className}`.trim()}
        role="img"
        aria-label="Twiggy Genie"
      >
        <circle cx="55" cy="55" r="47" fill="#FFF5E8" />
        <circle
          cx="55"
          cy="55"
          r="39"
          fill="none"
          stroke={ringColor}
          strokeWidth="3"
        />
        <path
          d="M28 57 Q55 83 82 57 L76 75 Q55 91 34 75 Z"
          fill="#E98232"
        />
        <path
          d="M30 55 Q55 68 80 55"
          fill="none"
          stroke={ringColor}
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M55 51 C49 38 63 33 62 22 C77 31 74 43 63 50"
          fill="none"
          stroke="#66865A"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path d="M60 36 Q46 24 43 39 Q50 47 60 36Z" fill="#66865A" />
        <path
          d="M70 21 L73 13 L76 21 L84 24 L76 27 L73 35 L70 27 L62 24Z"
          fill="#E98232"
        />
      </svg>
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 420 112"
      className={`shrink-0 ${className}`.trim()}
      role="img"
      aria-label="Twiggy Genie — Your AI Food Companion"
    >
      {/* Icon background */}
      <circle cx="55" cy="55" r="47" fill="#FFF5E8" />
      <circle
        cx="55"
        cy="55"
        r="39"
        fill="none"
        stroke={ringColor}
        strokeWidth="3"
      />

      {/* Food bowl */}
      <path d="M28 57 Q55 83 82 57 L76 75 Q55 91 34 75 Z" fill="#E98232" />
      <path
        d="M30 55 Q55 68 80 55"
        fill="none"
        stroke={ringColor}
        strokeWidth="3"
        strokeLinecap="round"
      />

      {/* Magical fresh leaf */}
      <path
        d="M55 51 C49 38 63 33 62 22 C77 31 74 43 63 50"
        fill="none"
        stroke="#66865A"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path d="M60 36 Q46 24 43 39 Q50 47 60 36Z" fill="#66865A" />

      {/* Genie sparkle */}
      <path
        d="M70 21 L73 13 L76 21 L84 24 L76 27 L73 35 L70 27 L62 24Z"
        fill="#E98232"
      />

      {/* Wordmark */}
      <text
        x="112"
        y="60"
        fontSize="43"
        fontWeight="800"
        fontFamily="Poppins, Inter, sans-serif"
        fill={wordmarkColor}
        letterSpacing="-2"
      >
        twiggy
      </text>

      <text
        x="266"
        y="60"
        fontSize="43"
        fontWeight="800"
        fontFamily="Poppins, Inter, sans-serif"
        fill="#E98232"
        letterSpacing="-2"
      >
        genie
      </text>

      {/* Tagline */}
      <text
        x="115"
        y="83"
        fontSize="11"
        fontWeight="600"
        fontFamily="Inter, sans-serif"
        fill={wordmarkColor}
        letterSpacing="2.4"
      >
        YOUR AI FOOD COMPANION
      </text>
    </svg>
  );
}
