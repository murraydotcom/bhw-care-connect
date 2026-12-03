/**
 * The two knobs that were "Tweaks" in the design prototype. Defaults match the
 * design the practice signed off on.
 */

/** Announcement box treatment in the masthead. */
export type AnnouncementStyle = 'sage' | 'violet' | 'card' | 'stone' | 'gold' | 'blue'

export const config = {
  /** Soft sage with a tinted edge — the chosen default. */
  announcementStyle: 'sage' as AnnouncementStyle,
  /** Show the partner discount codes on Ask NP Am recommendations. There are none yet. */
  showAffiliateCodes: false,
  /**
   * Show the Ask NP Am body map and picks. Off until the practice's real list is
   * ready; the entries in data/resources.ts are placeholders (Dec 3, Amaris).
   */
  showRecommendations: false,
}
