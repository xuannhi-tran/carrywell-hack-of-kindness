/** A passage the viewer should show: which version, which page, what to highlight. */
export interface SourceRef {
  versionId: string;
  title: string;
  version: string;
  page: number;
  quote?: string;
  derived?: boolean;
  /** A superseded version shown from a past case. */
  replaced?: boolean;
}
