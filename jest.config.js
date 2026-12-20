module.exports = {
  preset: '@react-native/jest-preset',
  testMatch: ['**/__tests__/**/*.test.[jt]s?(x)'],
  transformIgnorePatterns: ['node_modules/(?!((jest-)?react-native[^/]*|@react-native(-community)?|@react-navigation)/)'],
  setupFiles: ['<rootDir>/node_modules/@react-native/jest-preset/jest/setup.js', 'react-native-gesture-handler/jestSetup.js'],
};
