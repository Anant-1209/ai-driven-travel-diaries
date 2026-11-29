import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
    },
    password: {
      type: String,
      required: true,
    },
    profilePicture: {
      type: String,
      default:
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200',
    },
    isAdmin: {
      type: Boolean,
      default: false,
    },
    // True once Google has confirmed the user owns this email address.
    emailVerified: {
      type: Boolean,
      default: false,
    },
    // Sessions issued before this moment are rejected (password change, account takeover fix).
    passwordChangedAt: {
      type: Date,
      default: null,
    },
    savedPosts: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Post' }],
      default: [],
    },
  },
  { timestamps: true }
);

const User = mongoose.model('User', userSchema);

export default User;
