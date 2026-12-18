namespace Loopcraft.Web.Services;

public sealed class PatternValidationException(string message) : Exception(message);

public sealed class PatternConflictException(string message) : Exception(message);
