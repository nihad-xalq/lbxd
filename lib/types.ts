export type Work = {
  id: string;
  title: string;
  year: number | null;
  rating: number | null;
  liked: boolean;
  rewatch: boolean;
  watchedDate: string | null;
  loggedDate: string | null;
  review: string | null;
  posterUrl: string | null;
  link: string | null;
  tags: string[];
};

export type ListedFilm = {
  title: string;
  year: number | null;
  link: string | null;
};

export type FilmList = {
  id: string;
  title: string;
  description: string | null;
  link: string | null;
  films: ListedFilm[];
};

export type Tally = {
  label: string;
  count: number;
};

export type ProfileFigures = {
  films: number | null;
  thisYear: number | null;
  diary: number | null;
  ratings: number | null;
  reviews: number | null;
  watchlist: number | null;
  lists: number | null;
  following: number | null;
  followers: number | null;
};

export type Museum = {
  username: string;
  displayName: string;
  source: "diary" | "archive";
  profileUrl: string;
  avatarUrl: string | null;
  bio: string | null;
  works: Work[];
  favorites: Work[];
  likes: Work[];
  reviews: Work[];
  lists: FilmList[];
  waiting: Work[];
  watchedCount: number | null;
  figures: ProfileFigures | null;
  histogram: Tally[];
};
