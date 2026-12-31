package app.cash.quickjs;

import org.graalvm.polyglot.*;
import org.graalvm.polyglot.proxy.ProxyArray;
import org.graalvm.polyglot.proxy.ProxyExecutable;
import org.graalvm.polyglot.proxy.ProxyObject;

import java.io.Closeable;
import java.lang.reflect.Array;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.math.BigInteger;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;

public final class QuickJs implements Closeable {
    private Context context;

    public static QuickJs create() {
        return new QuickJs();
    }

    public QuickJs() {
        this.context = Context
                .newBuilder("js")
                // Madoyomi: scripts get no access to Java objects (upstream: HostAccess.ALL); see set()
                .allowHostAccess(HostAccess.NONE)
                .allowPolyglotAccess(PolyglotAccess.NONE)
                .allowHostClassLoading(false)
                .build();
        context.enter();
    }

    public Object evaluate(String script, String ignoredFileName) {
        return this.evaluate(script);
    }

    public Object evaluate(String script) {
        try {
            Value value = context.eval("js", script);
            return translateType(value);
        } catch (Exception exception) {
            throw new QuickJsException(exception.getMessage(), exception);
        }
    }

    private Object translateType(Value obj) {
        if (obj.isBoolean()) {
            return obj.asBoolean();
        } else if (obj.hasArrayElements()) {
            if (obj.getArraySize() == 0) {
                return new int[0];
            } else {
                Value element = obj.getArrayElement(0);
                if (element.isBoolean()) {
                    return obj.as(boolean[].class);
                } else if (element.isNumber()) {
                    if (element.fitsInInt()) {
                        return obj.as(int[].class);
                    } else if (element.fitsInBigInteger()) {
                        return Arrays.stream(obj.as(BigInteger[].class)).map(BigInteger::longValue).toArray();
                    } else {
                        return obj.as(double[].class);
                    }
                } else if (element.isHostObject()) {
                    return obj.as(Object[].class);
                } else if (element.isString()) {
                    return obj.as(String[].class);
                }
            }
        } else if (obj.isNumber()) {
            if (obj.fitsInInt()) {
                return obj.asInt();
            } else if (obj.fitsInBigInteger()) {
                return obj.asBigInteger().longValue();
            } else {
                return obj.asDouble();
            }
        } else if (obj.isHostObject()) {
            return obj.asHostObject();
        } else if (obj.isString()) {
            return obj.asString();
        }
        return obj;
    }

    public byte[] compile(String sourceCode, String ignoredFileName) {
        return sourceCode.getBytes();
    }

    public Object execute(byte[] bytecode) {
        return this.evaluate(new String(bytecode));
    }

    // Madoyomi: only the methods of the interface that the extension names, as in the real QuickJS (upstream: the object
    // itself, with everything Java lets a caller reach from it)
    public <T> void set(String name, Class<T> type, T object) {
        if (!type.isInterface()) {
            throw new UnsupportedOperationException("Only interfaces can be bound. Received: " + type);
        }
        if (!type.isInstance(object)) {
            throw new IllegalArgumentException(object + " is not an instance of " + type);
        }
        Map<String, Object> members = new HashMap<>();
        for (Method method : type.getMethods()) {
            if (Modifier.isStatic(method.getModifiers())) continue;
            if (members.put(method.getName(), (ProxyExecutable) args -> call(method, object, args)) != null) {
                throw new UnsupportedOperationException(method.getName() + " is overloaded in " + type);
            }
        }
        // read-only: a script can call the methods, not replace them
        context.getBindings("js").putMember(name, new ProxyObject() {
            @Override
            public Object getMember(String key) {
                return members.get(key);
            }

            @Override
            public Object getMemberKeys() {
                return ProxyArray.fromArray(members.keySet().toArray());
            }

            @Override
            public boolean hasMember(String key) {
                return members.containsKey(key);
            }

            @Override
            public void putMember(String key, Value value) {
                throw new UnsupportedOperationException(key + " can't be changed");
            }
        });
    }

    // Madoyomi
    private static Object call(Method method, Object object, Value[] args) {
        Class<?>[] types = method.getParameterTypes();
        Object[] converted = new Object[types.length];
        for (int i = 0; i < types.length; i++) {
            // an argument the script leaves out is null, as in the real QuickJS
            converted[i] = i < args.length ? toJava(args[i], types[i]) : null;
        }
        try {
            // the interface, or the object's class, may not be public
            method.setAccessible(true);
            return toScript(method.invoke(object, converted));
        } catch (InvocationTargetException e) {
            Throwable cause = e.getCause();
            if (cause instanceof RuntimeException) throw (RuntimeException) cause;
            if (cause instanceof Error) throw (Error) cause;
            throw new RuntimeException(cause);
        } catch (IllegalAccessException e) {
            throw new RuntimeException(e);
        }
    }

    // Madoyomi: an Object parameter gets a plain value (string, number, boolean or an array of them)
    private static Object toJava(Value value, Class<?> type) {
        if (value.isNull()) return null;
        if (type != Object.class) return value.as(type);
        if (value.isString()) return value.asString();
        if (value.isBoolean()) return value.asBoolean();
        if (value.isNumber()) return value.fitsInInt() ? (Object) value.asInt() : (Object) value.asDouble();
        if (value.hasArrayElements()) {
            Object[] array = new Object[(int) value.getArraySize()];
            for (int i = 0; i < array.length; i++) array[i] = toJava(value.getArrayElement(i), Object.class);
            return array;
        }
        return value.toString();
    }

    // Madoyomi: what a method returns: a plain value or an array of them; any other object stays closed to the script
    private static Object toScript(Object value) {
        if (value == null || !value.getClass().isArray()) return value;
        Object[] array = new Object[Array.getLength(value)];
        for (int i = 0; i < array.length; i++) array[i] = toScript(Array.get(value, i));
        return ProxyArray.fromArray(array);
    }

    @Override
    public void close() {
        if (this.context != null) {
            this.context.leave();
            this.context.close();
            this.context = null;
        }
    }
}
