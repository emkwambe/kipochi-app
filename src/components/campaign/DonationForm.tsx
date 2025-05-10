"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { makeDonationAction } from "@/lib/actions";
import { useCampaignsContext } from "@/contexts/CampaignsContext";
import { useToast } from "@/hooks/use-toast";
import type { Campaign, Donation } from "@/lib/types";
import { useState }
