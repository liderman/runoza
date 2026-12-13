export type SearchProviderView = {
  id: string;
  kind: string;
  name: string;
  enabled: boolean;
  preferred: boolean;
};
export type SearchSettings = {
  providers: SearchProviderView[];
  kinds: { id: string; name: string }[];
};
