import { Types } from 'mongoose';
import { Activity, Team, User, Workout } from '../models/index.js';

function isRecord(input: unknown): input is Record<string, unknown> {
  return typeof input === 'object' && input !== null && !Array.isArray(input);
}

function serviceError(status: number, message: string) {
  return Object.assign(new Error(message), { status });
}

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(input: unknown) {
  if (!isRecord(input)) {
    throw serviceError(400, 'Activity body must be an object');
  }

  const { userId, teamId, type, minutes } = input;
  const objectIdPattern = /^[\da-f]{24}$/i;
  if (
    typeof userId !== 'string'
    || !objectIdPattern.test(userId)
    || typeof teamId !== 'string'
    || !objectIdPattern.test(teamId)
  ) {
    throw serviceError(400, 'userId and teamId must be valid object IDs');
  }

  if (typeof type !== 'string' || !['walk', 'run', 'cycle', 'strength'].includes(type)) {
    throw serviceError(400, 'Activity type is invalid');
  }

  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes <= 0) {
    throw serviceError(400, 'minutes must be a positive number');
  }

  const [user, team] = await Promise.all([
    User.exists({ _id: userId }),
    Team.exists({ _id: teamId }),
  ]);
  if (!user || !team) {
    throw serviceError(404, 'The specified user or team was not found');
  }

  return Activity.create({
    user: userId,
    team: teamId,
    type,
    minutes,
    points: minutes,
    occurredAt: new Date(),
  });
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(input: unknown) {
  if (!isRecord(input)) {
    throw serviceError(400, 'Team body must be an object');
  }

  const { name, mascot } = input;
  if (typeof name !== 'string' || name.trim().length === 0) {
    throw serviceError(400, 'Team name is required');
  }
  if (typeof mascot !== 'string' || mascot.trim().length === 0) {
    throw serviceError(400, 'Team mascot is required');
  }

  const rawMembers = input.members === undefined ? [] : input.members;
  if (!Array.isArray(rawMembers)) {
    throw serviceError(400, 'Team members must be an array of user IDs');
  }

  const objectIdPattern = /^[\da-f]{24}$/i;
  const memberIds: string[] = [];
  for (const memberId of rawMembers) {
    if (typeof memberId !== 'string' || !objectIdPattern.test(memberId)) {
      throw serviceError(400, 'Each team member must have a valid user ID');
    }
    memberIds.push(memberId);
  }

  const existingMembers = await Promise.all(memberIds.map((memberId) => User.exists({ _id: memberId })));
  if (existingMembers.some((member) => !member)) {
    throw serviceError(400, 'Each team member must reference an existing user');
  }

  return Team.create({ name, mascot, members: memberIds });
}

export async function getLeaderboard() {
  const [teams, activityTotals] = await Promise.all([
    Team.find().select('_id name').lean(),
    Activity.aggregate<{ _id: Types.ObjectId; totalPoints: number }>([
      { $group: { _id: '$team', totalPoints: { $sum: '$points' } } },
    ]),
  ]);
  const pointsByTeam = new Map(activityTotals.map(({ _id, totalPoints }) => [_id.toString(), totalPoints]));

  return teams
    .map(({ _id, name }) => ({
      teamName: name,
      totalPoints: pointsByTeam.get(_id.toString()) ?? 0,
    }))
    .sort((a, b) => b.totalPoints - a.totalPoints || a.teamName.localeCompare(b.teamName))
    .map((team, index) => ({ ...team, rank: index + 1 }));
}

export async function suggestWorkouts(userEmail: string) {
  if (typeof userEmail !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userEmail)) {
    throw serviceError(400, 'A valid user email is required');
  }

  const user = await User.findOne({ email: userEmail }).lean();
  if (!user) {
    throw serviceError(404, 'User not found');
  }

  const recentActivity = await Activity.findOne({ user: user._id }).sort({ occurredAt: -1 }).lean();
  const activityFocus = recentActivity
    ? ({ walk: 'endurance', run: 'endurance', cycle: 'endurance', strength: 'strength' } as const)[recentActivity.type]
    : undefined;
  let focus = activityFocus ?? user.fitnessGoal;
  let reason = recentActivity && activityFocus
    ? `Recommended based on your recent ${recentActivity.type} activity.`
    : `Recommended to support your ${user.fitnessGoal} fitness goal.`;
  let workouts = await Workout.find({ focus }).lean();

  if (workouts.length === 0 && focus !== user.fitnessGoal) {
    focus = user.fitnessGoal;
    reason = `Recommended to support your ${user.fitnessGoal} fitness goal.`;
    workouts = await Workout.find({ focus }).lean();
  }

  return workouts.map((workout) => ({ ...workout, reason }));
}

export { User };
