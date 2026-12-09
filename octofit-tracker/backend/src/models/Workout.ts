import { Schema, model } from 'mongoose';

const workoutSchema = new Schema({
  title: String,
  focus: { type: String, required: true, enum: ['endurance', 'strength', 'mobility'] },
  minutes: { type: Number, required: true },
  difficulty: { type: String, required: true, enum: ['easy', 'moderate', 'hard'] },
});

export const Workout = model('Workout', workoutSchema);
