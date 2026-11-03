import type { GroupChat, GroupMessage, PersonalPR, UserProfile, WorkoutPost } from './types';

export type TabName = 'feed' | 'discover' | 'post' | 'chats' | 'profile';

/** Public, server-owned profile. Credentials never belong in this shape. */
export interface SocialUser extends Omit<UserProfile, 'password' | 'email'> {
  bio: string;
  followerCount: number;
  followingCount: number;
  postCount: number;
  isFollowing: boolean;
}

export interface SocialState {
  user: SocialUser;
  users: SocialUser[];
  following: SocialUser[];
  posts: WorkoutPost[];
  workoutDates: string[];
  prs: PersonalPR[];
  groups: GroupChat[];
  groupMessages: GroupMessage[];
}

export interface RegisterInput {
  name: string;
  handle: string;
  email: string;
  password: string;
  primaryGoal?: string;
}

export interface PostInput {
  exercise: string;
  notes: string;
  photo: string;
  date: string;
}
