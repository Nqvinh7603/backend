// Khung cảnh sau vườn: núi, đình làng, bụi tre. Màu lấy từ .pet-garden (pet.css) theo giờ.
export function GardenScene() {
  return (
    <svg className="pet-scene" viewBox="0 0 1040 290" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <circle cx="820" cy="66" r="26" fill="var(--sun)" />
      <g className="pet-night">
        <circle cx="832" cy="58" r="22" fill="var(--sky)" />
        <path d="M90 40h.1M210 72h.1M330 30h.1M470 60h.1M590 28h.1M700 78h.1M930 34h.1M1000 90h.1" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      </g>
      <g fill="var(--cloud)">
        <path d="M150 84c-12 0-17-10-11-18 5-6 13-6 18-2 4-13 24-15 31-3 11-6 25 2 23 13-1 6-6 10-13 10z" />
        <path d="M560 62c-10 0-14-8-9-15 4-5 10-5 15-1 4-11 20-12 26-2 9-5 20 1 19 10-1 5-5 8-11 8z" />
      </g>
      <path
        d="M0 214c20-6 26-70 48-92 12-12 26-4 34 14 8 20 16 40 34 46 14-30 22-84 46-92 20-6 34 22 42 52 8 26 20 44 44 48 40-4 52-54 78-58 22-2 34 40 66 46 40 4 60-14 96-12 50 2 74-22 100-60 16-22 38-20 50 4 12 26 22 60 52 66 30-6 36-38 58-42 22-2 34 38 62 44 40 4 70-30 108-26 34 4 60 26 122 30v108H0z"
        fill="var(--far)"
      />
      <path d="M0 232c120-34 250-30 390-14s250 14 380-4 200-10 270 2v74H0z" fill="var(--mid)" />
      <g transform="translate(806 138)">
        <path d="M14 40h92v44H14z" fill="#f3dcb4" />
        <path d="M14 40h92v7H14z" fill="#d9b98a" />
        <path d="M48 54h24v30H48zM24 54h14v14H24zM82 54h14v14H82z" fill="var(--door)" />
        <path d="M10 40h6v46h-6zM40 40h5v46h-5zM75 40h5v46h-5zM104 40h6v46h-6z" fill="#a8492f" />
        <path d="M-8 42C8 38 20 26 26 10h68c6 16 18 28 34 32-6 4-10 4-16 2H8c-6 2-10 2-16-2z" fill="#b9503a" />
        <path d="M26 10h68l3 6H23z" fill="#8f3a29" />
        <path d="M4 86h112v7H4z" fill="#b9a58c" />
      </g>
      <g transform="translate(58 0)">
        <g stroke="var(--bamboo)" strokeWidth="5" strokeLinecap="round" fill="none">
          <path d="M34 250V92M54 252V116M16 252V126" />
          <path d="M34 210h.1M34 170h.1M34 130h.1M54 214h.1M54 172h.1M16 212h.1M16 170h.1" stroke="var(--mid)" strokeWidth="7" strokeLinecap="butt" />
        </g>
        <path
          d="M34 96c14-8 28-6 38 4-14 4-28 4-38-4zM34 112c-14-8-26-6-36 2 12 6 26 6 36-2zM54 122c12-8 26-6 34 4-12 4-26 4-34-4zM34 140c12-4 24 0 30 8-12 2-24 0-30-8zM16 130c-8-8-18-8-26-2 8 6 18 6 26 2z"
          fill="var(--bamboo)"
        />
      </g>
      <path d="M0 246c200-14 420-12 620-4s300 4 420-4v52H0z" fill="var(--near)" />
    </svg>
  );
}
