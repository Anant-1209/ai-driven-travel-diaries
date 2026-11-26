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
        'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSKVgdPnMdBjCdxkKFnwvfzcvEA6RTfYRMuEA&s',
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
