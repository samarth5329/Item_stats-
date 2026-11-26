export function ShopIllustration() {
  return (
    <svg
      viewBox="0 0 260 150"
      className="h-32 w-auto select-none"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Soft sage background hills */}
      <path
        d="M12 135C40 105 90 95 140 112C185 127 225 102 252 135H12Z"
        fill="#EAF3E5"
      />
      {/* Store body */}
      <rect x="64" y="54" width="132" height="80" rx="8" fill="#FFFFFF" stroke="#D5E3D7" strokeWidth="2" />
      {/* Store interior shelves */}
      <rect x="78" y="74" width="60" height="44" rx="4" fill="#F7F9F6" stroke="#DCE8DE" strokeWidth="1.5" />
      <line x1="78" y1="89" x2="138" y2="89" stroke="#DCE8DE" strokeWidth="1.5" />
      <line x1="78" y1="104" x2="138" y2="104" stroke="#DCE8DE" strokeWidth="1.5" />
      {/* Shelf items */}
      <rect x="85" y="79" width="10" height="8" rx="2" fill="#4C8A5D" />
      <rect x="99" y="78" width="12" height="9" rx="2" fill="#D97706" opacity="0.85" />
      <rect x="115" y="80" width="10" height="7" rx="2" fill="#315F43" />
      <rect x="86" y="94" width="14" height="8" rx="2" fill="#84B892" />
      <rect x="105" y="93" width="11" height="9" rx="2" fill="#4C8A5D" />
      <rect x="120" y="95" width="10" height="7" rx="2" fill="#EAB308" opacity="0.8" />
      <rect x="87" y="109" width="10" height="7" rx="2" fill="#315F43" />
      <rect x="102" y="108" width="14" height="8" rx="2" fill="#4C8A5D" />
      {/* Door */}
      <rect x="150" y="74" width="34" height="60" rx="4" fill="#EAF3E5" stroke="#4C8A5D" strokeWidth="1.5" />
      <circle cx="157" cy="105" r="2.5" fill="#315F43" />
      {/* Awning */}
      <path d="M56 54L64 34H196L204 54H56Z" fill="#315F43" />
      <path d="M74 34H94L90 54H68L74 34Z" fill="#EAF3E5" />
      <path d="M114 34H134L133 54H111L114 34Z" fill="#EAF3E5" />
      <path d="M154 34H174L177 54H155L154 34Z" fill="#EAF3E5" />
      {/* Awning scalloped trim */}
      <circle cx="68" cy="54" r="6" fill="#4C8A5D" />
      <circle cx="80" cy="54" r="6" fill="#EAF3E5" />
      <circle cx="92" cy="54" r="6" fill="#4C8A5D" />
      <circle cx="104" cy="54" r="6" fill="#EAF3E5" />
      <circle cx="116" cy="54" r="6" fill="#4C8A5D" />
      <circle cx="128" cy="54" r="6" fill="#EAF3E5" />
      <circle cx="140" cy="54" r="6" fill="#4C8A5D" />
      <circle cx="152" cy="54" r="6" fill="#EAF3E5" />
      <circle cx="164" cy="54" r="6" fill="#4C8A5D" />
      <circle cx="176" cy="54" r="6" fill="#EAF3E5" />
      <circle cx="188" cy="54" r="6" fill="#4C8A5D" />
      {/* Potted plant on left */}
      <rect x="34" y="114" width="22" height="20" rx="4" fill="#4C8A5D" />
      <path d="M45 114C45 100 34 94 34 94C34 94 45 96 45 106C45 96 56 94 56 94C56 94 45 100 45 114Z" fill="#315F43" />
      {/* Fresh produce crate on right */}
      <rect x="204" y="116" width="28" height="18" rx="4" fill="#D97706" opacity="0.25" stroke="#B45309" strokeWidth="1.2" />
      <circle cx="213" cy="114" r="5" fill="#4C8A5D" />
      <circle cx="222" cy="114" r="5" fill="#D97706" opacity="0.85" />
      <circle cx="218" cy="109" r="4.5" fill="#315F43" />
      {/* Ground line */}
      <line x1="20" y1="134" x2="242" y2="134" stroke="#D5E3D7" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
