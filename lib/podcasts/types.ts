export type PodcastLink = {
  id: string;
  listId: string;
  title: string;
  url: string;
};

export type PodcastList = {
  id: string;
  name: string;
  links: PodcastLink[];
};
