import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  generateSyncApiKey,
  setRefreshCookie,
  clearRefreshCookie,
} from '../utils/tokens.js';

const serializeUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  syncApiKey: user.syncApiKey,
  preferences: user.preferences,
  createdAt: user.createdAt,
});

export const register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({
      name,
      email: email.toLowerCase(),
      passwordHash,
    });

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);
    setRefreshCookie(res, refreshToken);

    return res.status(201).json({
      user: serializeUser(user),
      accessToken,
    });
  } catch (err) {
    return next(err);
  }
};

export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);
    setRefreshCookie(res, refreshToken);

    return res.status(200).json({
      user: serializeUser(user),
      accessToken,
    });
  } catch (err) {
    return next(err);
  }
};

export const refresh = async (req, res) => {
  const token = req.cookies?.refreshToken;
  if (!token) {
    return res.status(401).json({ message: 'No refresh token provided.' });
  }

  try {
    const decoded = verifyRefreshToken(token);
    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({ message: 'User no longer exists.' });
    }

    const accessToken = generateAccessToken(user);
    const newRefreshToken = generateRefreshToken(user);
    setRefreshCookie(res, newRefreshToken);

    return res.status(200).json({
      user: serializeUser(user),
      accessToken,
    });
  } catch (err) {
    clearRefreshCookie(res);
    return res.status(401).json({ message: 'Invalid or expired refresh token.' });
  }
};

export const logout = (req, res) => {
  clearRefreshCookie(res);
  return res.status(200).json({ message: 'Logged out successfully.' });
};

export const getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found.' });
    return res.status(200).json({ user: serializeUser(user) });
  } catch (err) {
    return next(err);
  }
};

export const regenerateSyncApiKey = async (req, res, next) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.user.id,
      { syncApiKey: generateSyncApiKey() },
      { new: true }
    );
    return res.status(200).json({ syncApiKey: user.syncApiKey });
  } catch (err) {
    return next(err);
  }
};

export const updatePreferences = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found.' });

    user.preferences = {
      ...user.preferences.toObject(),
      ...req.body,
    };
    await user.save();

    return res.status(200).json({ user: serializeUser(user) });
  } catch (err) {
    return next(err);
  }
};
