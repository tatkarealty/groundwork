// Some shared Groundwork modules expect a global React (the website loads it from a script tag).
import React from 'react';
(globalThis as any).React = React;
