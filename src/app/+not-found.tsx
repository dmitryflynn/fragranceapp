import React from 'react';
import { router } from 'expo-router';
import {Shell,Empty,Button} from '../ui';
export default function NotFound(){return <Shell title="A little off the trail."><Empty title="This page isn't here" description="Your library is waiting for you." action={<Button title="Back to discovery" onPress={()=>router.replace('/')}/>}/></Shell>;}
